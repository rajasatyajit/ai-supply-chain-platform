import { NextRequest } from 'next/server';
import { logisticsGraph } from '@/lib/graph/graph';
import { loadGraphFromDb } from '@/lib/graph/db-repository';
import { seedGraph } from '@/lib/graph/seed';
import { recordRequest } from '@/lib/discovery/rate-tracker';
import { batchLoadGeometries } from '@/lib/routing/geometry-cache';
import type { GraphNode, GraphEdge } from '@/lib/graph/types';
import { httpRequestsTotal, httpRequestDuration, graphQueryTotal } from '@/lib/metrics/registry';

let initialized = false;
let lastLoadTime = 0;
const RELOAD_INTERVAL_MS = 30_000;

// Cached stats — rebuilt only when graph reloads, not per request
let cachedStats: { totalNodes: number; totalEdges: number; byType: Record<string, number> } | null = null;
let cachedNodeMap: Map<string, GraphNode> | null = null;

function rebuildCaches() {
  const allNodes = logisticsGraph.getAllNodes();
  const allEdges = logisticsGraph.getAllEdges();

  // O(n) stats via single pass
  const byType: Record<string, number> = {};
  for (const n of allNodes) {
    byType[n.type] = (byType[n.type] ?? 0) + 1;
  }
  cachedStats = { totalNodes: allNodes.length, totalEdges: allEdges.length, byType };
  cachedNodeMap = new Map(allNodes.map(n => [n.id, n]));
}

async function ensureGraphLoaded() {
  const now = Date.now();
  if (initialized && (now - lastLoadTime) < RELOAD_INTERVAL_MS) return;

  try {
    const { nodes, edges } = await loadGraphFromDb();
    if (nodes > 0) {
      initialized = true;
      lastLoadTime = now;
      rebuildCaches();
      console.log(`[graph] Loaded ${nodes} nodes, ${edges} edges from database`);
      return;
    }
  } catch (e) {
    console.warn('[graph] DB load failed, falling back to seed data:', e instanceof Error ? e.message : e);
  }

  if (!initialized) {
    seedGraph();
    initialized = true;
    lastLoadTime = now;
    rebuildCaches();
    console.log('[graph] Loaded seed data (in-memory only)');
  }
}

function buildNodeGeoJSON(nodes: GraphNode[]) {
  return {
    type: 'FeatureCollection' as const,
    features: nodes.map(n => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [n.lng, n.lat] },
      properties: {
        id: n.id,
        name: n.name,
        type: n.type,
        region: n.region,
        country: n.country,
        status: n.status,
        congestionLevel: n.congestionLevel,
        utilization: n.utilization,
        processingTimeHours: n.processingTimeHours,
        capacity: n.capacity,
      },
    })),
  };
}

function buildEdgeGeoJSON(
  edges: GraphEdge[],
  nodeMap: Map<string, GraphNode>,
  geometryMap?: Map<string, [number, number][]>,
) {
  const features = [];
  for (const e of edges) {
    const from = nodeMap.get(e.fromNodeId);
    const to = nodeMap.get(e.toNodeId);
    if (!from || !to) continue;

    // Use cached polyline if available, otherwise straight line
    const cachedCoords = geometryMap?.get(e.id);
    const coordinates = cachedCoords && cachedCoords.length >= 2
      ? cachedCoords
      : [[from.lng, from.lat], [to.lng, to.lat]];

    features.push({
      type: 'Feature' as const,
      geometry: {
        type: 'LineString' as const,
        coordinates,
      },
      properties: {
        id: e.id,
        fromNodeId: e.fromNodeId,
        toNodeId: e.toNodeId,
        mode: e.mode,
        distanceKm: e.distanceKm,
        durationHours: e.currentDurationHours,
        costUsd: e.currentCostUsd,
        riskScore: e.riskScore,
        reliability: e.reliability,
        disrupted: e.activeDisruptions.length > 0,
      },
    });
  }
  return { type: 'FeatureCollection' as const, features };
}

export async function GET(req: NextRequest) {
  const reqStart = performance.now();
  recordRequest();
  graphQueryTotal.inc({ type: 'viewport' });
  await ensureGraphLoaded();

  const params = req.nextUrl.searchParams;
  const format = params.get('format');
  const south = params.get('south') ? parseFloat(params.get('south')!) : undefined;
  const west = params.get('west') ? parseFloat(params.get('west')!) : undefined;
  const north = params.get('north') ? parseFloat(params.get('north')!) : undefined;
  const east = params.get('east') ? parseFloat(params.get('east')!) : undefined;
  const maxEdges = Math.min(parseInt(params.get('maxEdges') ?? '2000'), 5000);
  const zoom = parseInt(params.get('zoom') ?? '2');
  const offset = parseInt(params.get('offset') ?? '0');
  const limit = Math.min(parseInt(params.get('limit') ?? '0'), 10000); // 0 = no pagination
  const layer = params.get('layer'); // 'nodes' | 'edges' | null (both)

  // Early exit for batch mode: skip expensive work on the layer we don't need
  const hasBbox = south !== undefined && west !== undefined && north !== undefined && east !== undefined;
  const batchMode = format === 'geojson' && limit > 0;

  let nodes: GraphNode[] = [];
  let edges: GraphEdge[] = [];

  // Only fetch the data we actually need
  const needNodes = !batchMode || layer !== 'edges';
  const needEdges = !batchMode || layer === 'edges' || !batchMode;

  if (needNodes) {
    nodes = logisticsGraph.getAllNodes();
    if (hasBbox) {
      nodes = nodes.filter(n => n.lat >= south && n.lat <= north && n.lng >= west && n.lng <= east);
    }
    // At very low zoom, thin out nodes
    if (zoom <= 3 && nodes.length > 500) {
      const cellSize = zoom <= 2 ? 4 : 2;
      const seen = new Set<string>();
      nodes = nodes.filter(n => {
        const key = `${Math.floor(n.lat / cellSize)}_${Math.floor(n.lng / cellSize)}_${n.type}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
  }

  if (needEdges && (!batchMode || layer === 'edges')) {
    edges = logisticsGraph.getAllEdges();
    if (hasBbox) {
      // Need visible node IDs for edge filtering
      const visibleNodes = needNodes ? nodes : logisticsGraph.getAllNodes().filter(
        n => n.lat >= south && n.lat <= north && n.lng >= west && n.lng <= east
      );
      const visibleNodeIds = new Set(visibleNodes.map(n => n.id));
      edges = edges.filter(e => visibleNodeIds.has(e.fromNodeId) && visibleNodeIds.has(e.toNodeId));
    }
    if (edges.length > maxEdges) {
      edges.sort((a, b) => b.distanceKm - a.distanceKm);
      edges = edges.slice(0, maxEdges);
    }
  }

  // Use cached stats (rebuilt on graph reload, not per-request)
  const stats = {
    visibleNodes: nodes.length,
    visibleEdges: edges.length,
    totalNodes: cachedStats?.totalNodes ?? 0,
    totalEdges: cachedStats?.totalEdges ?? 0,
    byType: cachedStats?.byType ?? {},
  };

  if (format === 'geojson') {
    const nodeMap = cachedNodeMap!;

    if (batchMode) {
      if (layer === 'edges') {
        const batch = edges.slice(offset, offset + limit);
        const geometryMap = await batchLoadGeometries(batch.map(e => e.id), zoom);
        return Response.json({
          edges: buildEdgeGeoJSON(batch, nodeMap, geometryMap),
          stats,
          pagination: { offset, limit, total: edges.length, hasMore: offset + limit < edges.length },
        });
      }
      const batch = nodes.slice(offset, offset + limit);
      return Response.json({
        nodes: buildNodeGeoJSON(batch),
        stats,
        pagination: { offset, limit, total: nodes.length, hasMore: offset + limit < nodes.length },
      });
    }

    // Non-paginated: both layers — skip geometry lookup for full dumps
    // (too many edges to query + would bloat response)
    if (!needEdges) {
      edges = logisticsGraph.getAllEdges();
    }
    return Response.json({
      nodes: buildNodeGeoJSON(nodes),
      edges: buildEdgeGeoJSON(edges, nodeMap),
      stats,
    });
  }

  // Default JSON
  httpRequestDuration.observe({ route: '/api/graph', method: 'GET' }, (performance.now() - reqStart) / 1000);
  httpRequestsTotal.inc({ route: '/api/graph', method: 'GET', status: '200' });
  return Response.json({ nodes, edges, stats });
}
