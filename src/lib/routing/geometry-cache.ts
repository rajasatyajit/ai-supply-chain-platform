/**
 * Route geometry cache.
 * Checks DB for pre-computed geometry, computes on miss, stores for reuse.
 * Background batch population runs with bounded concurrency.
 */

import { prisma } from '@/lib/db/client';
import type { GraphEdge, GraphNode } from '@/lib/graph/types';
import { getRouteGeometry } from './router';

type Coord = [number, number];

interface CachedGeometry {
  polyline: Coord[];
  simplifiedZ5: Coord[];
  simplifiedZ9: Coord[];
  source: string;
}

/**
 * Get geometry for a single edge — from cache or compute + store.
 */
export async function getOrComputeGeometry(
  edge: GraphEdge,
  fromNode: GraphNode,
  toNode: GraphNode,
): Promise<CachedGeometry> {
  // Check DB cache first
  const cached = await prisma.routeGeometry.findUnique({
    where: { edgeId: edge.id },
  });

  if (cached) {
    return {
      polyline: cached.polyline as Coord[],
      simplifiedZ5: (cached.simplifiedZ5 ?? cached.polyline) as Coord[],
      simplifiedZ9: (cached.simplifiedZ9 ?? cached.polyline) as Coord[],
      source: cached.source,
    };
  }

  // Compute fresh
  const result = await getRouteGeometry(edge, fromNode, toNode);

  // Store in background (don't block response)
  geometryTableEmpty = false; // invalidate empty-table cache
  prisma.routeGeometry.create({
    data: {
      edgeId: edge.id,
      mode: edge.mode,
      polyline: result.polyline as unknown as number[][],
      simplifiedZ5: result.simplifiedZ5 as unknown as number[][],
      simplifiedZ9: result.simplifiedZ9 as unknown as number[][],
      source: result.source,
    },
  }).catch(err => {
    // Unique constraint race — another request got there first, fine
    if (err?.code !== 'P2002') {
      console.warn('[geometry-cache] Failed to store geometry:', err instanceof Error ? err.message : err);
    }
  });

  return result;
}

/**
 * Batch-load cached geometries for multiple edges in a single DB query.
 * Returns a Map keyed by edge ID. Missing edges are NOT computed — use
 * getOrComputeGeometry for on-demand computation.
 */
// Simple cached count to avoid querying an empty table repeatedly
let geometryTableEmpty: boolean | null = null;
let lastEmptyCheck = 0;
const EMPTY_CHECK_INTERVAL_MS = 60_000;

async function isGeometryTableEmpty(): Promise<boolean> {
  const now = Date.now();
  if (geometryTableEmpty !== null && now - lastEmptyCheck < EMPTY_CHECK_INTERVAL_MS) {
    return geometryTableEmpty;
  }
  const count = await prisma.routeGeometry.count({ take: 1 });
  geometryTableEmpty = count === 0;
  lastEmptyCheck = now;
  return geometryTableEmpty;
}

// Max edge IDs per IN clause to avoid huge queries
const MAX_BATCH_QUERY_SIZE = 500;

export async function batchLoadGeometries(
  edgeIds: string[],
  zoom?: number,
): Promise<Map<string, Coord[]>> {
  if (edgeIds.length === 0) return new Map();

  // Fast path: skip DB entirely if geometry table is empty
  if (await isGeometryTableEmpty()) return new Map();

  // Cap query size — for very large edge sets, only look up a subset
  const queryIds = edgeIds.length > MAX_BATCH_QUERY_SIZE
    ? edgeIds.slice(0, MAX_BATCH_QUERY_SIZE)
    : edgeIds;

  const rows = await prisma.routeGeometry.findMany({
    where: { edgeId: { in: queryIds } },
    select: {
      edgeId: true,
      polyline: true,
      simplifiedZ5: true,
      simplifiedZ9: true,
    },
  });

  const result = new Map<string, Coord[]>();
  for (const row of rows) {
    let coords: Coord[];
    if (zoom !== undefined && zoom <= 5 && row.simplifiedZ5) {
      coords = row.simplifiedZ5 as Coord[];
    } else if (zoom !== undefined && zoom <= 9 && row.simplifiedZ9) {
      coords = row.simplifiedZ9 as Coord[];
    } else {
      coords = row.polyline as Coord[];
    }
    result.set(row.edgeId, coords);
  }

  return result;
}

/**
 * Background bulk population of geometry for new edges.
 * Bounded concurrency: local engines (maritime, air) run freely,
 * OSRM-based engines (road, rail) limited to 1 concurrent to respect rate limits.
 */
export async function populateGeometryBatch(
  edges: GraphEdge[],
  nodeMap: Map<string, GraphNode>,
): Promise<{ computed: number; skipped: number; failed: number }> {
  // Filter to edges without cached geometry
  const existingIds = new Set(
    (await prisma.routeGeometry.findMany({
      where: { edgeId: { in: edges.map(e => e.id) } },
      select: { edgeId: true },
    })).map(r => r.edgeId)
  );

  const missing = edges.filter(e => !existingIds.has(e.id));
  if (missing.length === 0) return { computed: 0, skipped: edges.length, failed: 0 };

  // Split into local (can run parallel) and remote (must serialize for rate limits)
  const local = missing.filter(e => e.mode === 'maritime' || e.mode === 'air' || e.mode === 'pipeline');
  const remote = missing.filter(e => e.mode === 'road' || e.mode === 'rail');

  let computed = 0;
  let failed = 0;

  // Local engines: parallel
  const localResults = await Promise.allSettled(
    local.map(async edge => {
      const from = nodeMap.get(edge.fromNodeId);
      const to = nodeMap.get(edge.toNodeId);
      if (!from || !to) return;
      await getOrComputeGeometry(edge, from, to);
    })
  );
  for (const r of localResults) {
    if (r.status === 'fulfilled') computed++;
    else failed++;
  }

  // Remote engines: serial to respect OSRM rate limits
  for (const edge of remote) {
    const from = nodeMap.get(edge.fromNodeId);
    const to = nodeMap.get(edge.toNodeId);
    if (!from || !to) continue;
    try {
      await getOrComputeGeometry(edge, from, to);
      computed++;
    } catch {
      failed++;
    }
  }

  return { computed, skipped: existingIds.size, failed };
}
