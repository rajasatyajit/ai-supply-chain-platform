import { NextRequest } from 'next/server';
import { z } from 'zod';
import { logisticsGraph } from '@/lib/graph/graph';
import { loadGraphFromDb } from '@/lib/graph/db-repository';
import { recordRequest } from '@/lib/discovery/rate-tracker';
import { batchLoadGeometries } from '@/lib/routing/geometry-cache';
import type { PathResult } from '@/lib/graph/types';
import { httpRequestsTotal, httpRequestDuration, routePlannerDuration, routePlannerTotal, graphQueryTotal } from '@/lib/metrics/registry';

let initialized = false;

async function ensureLoaded() {
  if (initialized) return;
  try {
    const { nodes } = await loadGraphFromDb();
    if (nodes > 0) initialized = true;
  } catch {
    // graph may already be loaded from seed
  }
  initialized = true;
}

const RouteRequestSchema = z.object({
  origin: z.string().min(1),
  destination: z.string().min(1),
  waypoints: z.array(z.string()).default([]),
  optimizeFor: z.enum(['time', 'cost', 'risk', 'balanced']).default('balanced'),
  alternatives: z.number().int().min(1).max(5).default(3),
  constraints: z.object({
    maxDurationHours: z.number().positive().optional(),
    maxCostUsd: z.number().positive().optional(),
    maxRiskScore: z.number().min(0).max(1).optional(),
    allowedModes: z.array(z.enum(['maritime', 'air', 'rail', 'road', 'pipeline'])).optional(),
  }).optional(),
});

// POST: compute route
export async function POST(req: NextRequest) {
  const reqStart = performance.now();
  recordRequest();
  graphQueryTotal.inc({ type: 'route' });
  await ensureLoaded();

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = RouteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: 'Invalid request', details: parsed.error.issues }, { status: 400 });
  }

  const { origin, destination, waypoints, optimizeFor, alternatives, constraints: rawConstraints } = parsed.data;

  // Validate all node IDs exist
  const allStops = [origin, ...waypoints, destination];
  const missing = allStops.filter(id => !logisticsGraph.getNode(id));
  if (missing.length > 0) {
    // Try fuzzy match by name
    const allNodes = logisticsGraph.getAllNodes();
    const resolved = new Map<string, string>();
    for (const id of missing) {
      const match = allNodes.find(n =>
        n.name.toLowerCase() === id.toLowerCase() ||
        n.id === id
      );
      if (match) resolved.set(id, match.id);
    }
    const stillMissing = missing.filter(id => !resolved.has(id));
    if (stillMissing.length > 0) {
      return Response.json({
        error: 'Facilities not found',
        missing: stillMissing,
        hint: 'Use GET /api/route-planner?search=<name> to find facility IDs',
      }, { status: 404 });
    }
    // Replace with resolved IDs
    for (const [old, resolved_id] of resolved) {
      const idx = allStops.indexOf(old);
      if (idx !== -1) allStops[idx] = resolved_id;
    }
  }

  const resolvedOrigin = allStops[0];
  const resolvedDest = allStops[allStops.length - 1];
  const resolvedWaypoints = allStops.slice(1, -1);

  // Build constraints
  const pathConstraints = rawConstraints ? {
    maxDurationHours: rawConstraints.maxDurationHours,
    maxCostUsd: rawConstraints.maxCostUsd,
    maxRiskScore: rawConstraints.maxRiskScore,
    allowedModes: rawConstraints.allowedModes ? new Set(rawConstraints.allowedModes) : undefined,
  } : undefined;

  const startTime = Date.now();

  /** Build concatenated polyline geometry for a route's edges. */
  async function buildRouteGeometry(route: PathResult): Promise<[number, number][]> {
    const geoMap = await batchLoadGeometries(route.edgeIds);
    const coords: [number, number][] = [];
    for (const edgeId of route.edgeIds) {
      const segment = geoMap.get(edgeId);
      if (segment && segment.length >= 2) {
        // Skip first point if it duplicates the end of previous segment
        const start = coords.length > 0 ? 1 : 0;
        coords.push(...segment.slice(start));
      } else {
        // Fallback: straight line from edge endpoints
        const edge = logisticsGraph.getEdge(edgeId);
        if (edge) {
          const from = logisticsGraph.getNode(edge.fromNodeId);
          const to = logisticsGraph.getNode(edge.toNodeId);
          if (from && to) {
            if (coords.length === 0) coords.push([from.lng, from.lat]);
            coords.push([to.lng, to.lat]);
          }
        }
      }
    }
    return coords;
  }

  if (resolvedWaypoints.length > 0) {
    // Multi-stop route
    const result = logisticsGraph.findMultiStopRoute(
      resolvedOrigin, resolvedDest, resolvedWaypoints, optimizeFor, pathConstraints
    );

    if (!result) {
      return Response.json({
        error: 'No route found',
        origin: resolvedOrigin,
        destination: resolvedDest,
        waypoints: resolvedWaypoints,
        hint: 'One or more segments may be unconnected. Try fewer waypoints or different facilities.',
      }, { status: 404 });
    }

    // Enrich with facility names, coordinates, and route geometry
    const stopDetails = result.stops.map(id => {
      const node = logisticsGraph.getNode(id);
      return { id, name: node?.name ?? id, type: node?.type, region: node?.region, country: node?.country, lat: node?.lat, lng: node?.lng };
    });
    const geometry = await buildRouteGeometry(result);

    return Response.json({
      type: 'multi-stop',
      route: {
        ...result,
        stopDetails,
        geometry,
      },
      computedAt: new Date().toISOString(),
      computeTimeMs: Date.now() - startTime,
      optimizeFor,
    });
  }

  // Direct route (no waypoints) — return k alternatives
  const routes = logisticsGraph.findKShortestPaths(
    resolvedOrigin, resolvedDest, alternatives, optimizeFor, pathConstraints
  );

  if (routes.length === 0) {
    return Response.json({
      error: 'No route found',
      origin: resolvedOrigin,
      destination: resolvedDest,
    }, { status: 404 });
  }

  const originNode = logisticsGraph.getNode(resolvedOrigin);
  const destNode = logisticsGraph.getNode(resolvedDest);

  // Enrich each route with node names, coordinates, and geometry
  const enrichedRoutes = await Promise.all(routes.map(async r => ({
    ...r,
    stopDetails: r.nodeIds.map(id => {
      const node = logisticsGraph.getNode(id);
      return { id, name: node?.name ?? id, type: node?.type, region: node?.region, country: node?.country, lat: node?.lat, lng: node?.lng };
    }),
    geometry: await buildRouteGeometry(r),
  })));

  const elapsed = (performance.now() - reqStart) / 1000;
  routePlannerDuration.observe({ optimize_for: optimizeFor }, elapsed);
  routePlannerTotal.inc({ optimize_for: optimizeFor, status: 'success' });
  httpRequestDuration.observe({ route: '/api/route-planner', method: 'POST' }, elapsed);
  httpRequestsTotal.inc({ route: '/api/route-planner', method: 'POST', status: '200' });

  return Response.json({
    type: 'direct',
    origin: { id: resolvedOrigin, name: originNode?.name, type: originNode?.type, region: originNode?.region },
    destination: { id: resolvedDest, name: destNode?.name, type: destNode?.type, region: destNode?.region },
    recommended: enrichedRoutes[0],
    alternatives: enrichedRoutes.slice(1),
    computedAt: new Date().toISOString(),
    computeTimeMs: Date.now() - startTime,
    optimizeFor,
  });
}

// GET: search for facilities by name (for the route planner UI)
export async function GET(req: NextRequest) {
  recordRequest();
  await ensureLoaded();

  const search = req.nextUrl.searchParams.get('search');
  const region = req.nextUrl.searchParams.get('region');
  const type = req.nextUrl.searchParams.get('type');
  const limit = Math.min(parseInt(req.nextUrl.searchParams.get('limit') ?? '20'), 100);

  let nodes = logisticsGraph.getAllNodes();

  if (search) {
    const q = search.toLowerCase();
    nodes = nodes.filter(n =>
      n.name.toLowerCase().includes(q) ||
      n.id.toLowerCase().includes(q) ||
      n.country.toLowerCase().includes(q)
    );
  }
  if (region) {
    nodes = nodes.filter(n => n.region === region);
  }
  if (type) {
    nodes = nodes.filter(n => n.type === type);
  }

  const results = nodes.slice(0, limit).map(n => ({
    id: n.id,
    name: n.name,
    type: n.type,
    region: n.region,
    country: n.country,
    lat: n.lat,
    lng: n.lng,
  }));

  return Response.json({ results, total: nodes.length });
}
