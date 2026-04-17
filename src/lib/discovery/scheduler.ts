import { prisma } from '@/lib/db/client';
import { runDiscovery } from './runner';
import { inferEdges } from './edge-inference';
import { loadGraphFromDb } from '@/lib/graph/db-repository';
import { logisticsGraph } from '@/lib/graph/graph';
import { isOffPeak } from './rate-tracker';
import { populateGeometryBatch } from '@/lib/routing/geometry-cache';
import {
  discoveryBackoffEvents,
  discoveryWorkerActive,
  facilityNodesTotal,
  logisticsEdgesTotal,
} from '@/lib/metrics/registry';

const FACILITY_TYPES = ['seaport', 'airport', 'rail_terminal', 'warehouse', 'factory', 'granary'] as const;

const REGIONS = [
  'East Asia', 'Southeast Asia', 'South Asia', 'Middle East',
  'Western Europe', 'Eastern Europe', 'North Africa', 'Sub-Saharan Africa',
  'North America', 'South America', 'Oceania', 'Central Asia',
] as const;

const DISCOVERY_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
const LIMIT_PER_RUN = 500;

let schedulerRunning = false;
let schedulerTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Find the next (region, facilityType) pair that has the least coverage.
 * Queries DiscoveryRun + FacilityNode to find gaps.
 */
async function findNextTarget(): Promise<{ region: string; facilityType: string } | null> {
  // Count existing nodes per (region, type)
  const coverage = await prisma.facilityNode.groupBy({
    by: ['region', 'type'],
    _count: true,
  });

  const coverageMap = new Map<string, number>();
  for (const row of coverage) {
    coverageMap.set(`${row.region}|${row.type}`, row._count);
  }

  // Check which (region, type) pairs have active/recent runs (skip them)
  const recentRuns = await prisma.discoveryRun.findMany({
    where: {
      status: 'running',
    },
    select: { region: true, facilityType: true },
  });
  const runningKeys = new Set(
    recentRuns.map(r => `${r.region ?? ''}|${r.facilityType}`)
  );

  // Find the pair with lowest coverage
  let bestKey: { region: string; facilityType: string } | null = null;
  let bestCount = Infinity;

  for (const region of REGIONS) {
    for (const type of FACILITY_TYPES) {
      const key = `${region}|${type}`;
      if (runningKeys.has(key)) continue;

      const count = coverageMap.get(key) ?? 0;
      if (count < bestCount) {
        bestCount = count;
        bestKey = { region, facilityType: type };
      }
    }
  }

  return bestKey;
}

/**
 * Run one discovery cycle: discover a gap, infer edges, reload graph.
 */
async function runCycle(): Promise<void> {
  // Gate on off-peak: skip aggressive discovery during high traffic
  if (!isOffPeak()) {
    discoveryBackoffEvents.inc();
    console.log('[scheduler] Skipping cycle: serving-path traffic above off-peak threshold');
    return;
  }

  const target = await findNextTarget();
  if (!target) {
    console.log('[scheduler] All region/type pairs covered or busy, skipping cycle');
    return;
  }

  console.log(`[scheduler] Starting discovery: ${target.facilityType} in ${target.region}`);

  const run = await prisma.discoveryRun.create({
    data: {
      source: target.facilityType === 'airport' ? 'all' : 'overpass',
      region: target.region,
      facilityType: target.facilityType,
      status: 'running',
    },
  });

  discoveryWorkerActive.set(1);
  try {
    await runDiscovery(run.id, {
      source: target.facilityType === 'airport' ? 'all' : 'overpass',
      facilityType: target.facilityType,
      region: { name: target.region },
      limit: LIMIT_PER_RUN,
    });

    console.log(`[scheduler] Discovery complete for ${target.facilityType} in ${target.region}, inferring edges...`);

    // Preemption check: abort if traffic spiked during discovery
    if (!isOffPeak()) {
      console.log('[scheduler] Traffic spike detected — skipping edge inference, will resume next cycle');
      await prisma.discoveryRun.update({ where: { id: run.id }, data: { status: 'completed', completedAt: new Date() } });
      await loadGraphFromDb();
      return;
    }

    // Reload graph from DB so inferEdges sees the new nodes
    await loadGraphFromDb();

    // Infer edges for the discovered region
    const edgeResult = await inferEdges({ region: target.region });
    console.log(`[scheduler] Edge inference: ${edgeResult.created} created, ${edgeResult.skipped} skipped`);

    // Update discovery run with edge count
    await prisma.discoveryRun.update({
      where: { id: run.id },
      data: { edgesCreated: edgeResult.created },
    });

    // Reload graph again so the in-memory graph has the new edges
    await loadGraphFromDb();

    // Populate route geometry for new edges (background, best-effort)
    if (edgeResult.created > 0 && isOffPeak()) {
      try {
        const allEdges = logisticsGraph.getAllEdges();
        const allNodes = logisticsGraph.getAllNodes();
        const nodeMap = new Map(allNodes.map(n => [n.id, n]));
        // Only populate geometry for edges in the discovered region
        const regionNodes = new Set(allNodes.filter(n => n.region === target.region).map(n => n.id));
        const regionEdges = allEdges.filter(e => regionNodes.has(e.fromNodeId) || regionNodes.has(e.toNodeId));
        const geoResult = await populateGeometryBatch(regionEdges, nodeMap);
        console.log(`[scheduler] Geometry population: ${geoResult.computed} computed, ${geoResult.skipped} cached, ${geoResult.failed} failed`);
      } catch (geoErr) {
        console.warn('[scheduler] Geometry population failed:', geoErr instanceof Error ? geoErr.message : geoErr);
      }
    }

    // Update graph gauge metrics
    const allNodes = logisticsGraph.getAllNodes();
    const allEdges = logisticsGraph.getAllEdges();
    const nodesByType: Record<string, number> = {};
    for (const n of allNodes) nodesByType[n.type] = (nodesByType[n.type] ?? 0) + 1;
    for (const [t, c] of Object.entries(nodesByType)) facilityNodesTotal.set({ type: t }, c);
    const edgesByMode: Record<string, number> = {};
    for (const e of allEdges) edgesByMode[e.mode] = (edgesByMode[e.mode] ?? 0) + 1;
    for (const [m, c] of Object.entries(edgesByMode)) logisticsEdgesTotal.set({ mode: m }, c);

  } catch (err) {
    console.error(`[scheduler] Cycle failed:`, err);
    await prisma.discoveryRun.update({
      where: { id: run.id },
      data: {
        status: 'failed',
        error: err instanceof Error ? err.message : String(err),
        completedAt: new Date(),
      },
    }).catch(() => {});
  } finally {
    discoveryWorkerActive.set(0);
  }
}

/**
 * Start the auto-discovery scheduler.
 * Runs immediately on first call, then every 15 minutes.
 * Safe to call multiple times — only one scheduler runs.
 */
export function startDiscoveryScheduler(): void {
  if (schedulerRunning) return;
  schedulerRunning = true;

  console.log('[scheduler] Auto-discovery scheduler started (interval: 15 min)');

  // Run first cycle after a short delay (let the server finish initializing)
  schedulerTimer = setTimeout(async function tick() {
    try {
      await runCycle();
    } catch (err) {
      console.error('[scheduler] Unhandled cycle error:', err);
    }
    // Schedule next cycle
    schedulerTimer = setTimeout(tick, DISCOVERY_INTERVAL_MS);
  }, 5_000); // 5 second initial delay
}

export function stopDiscoveryScheduler(): void {
  if (schedulerTimer) {
    clearTimeout(schedulerTimer);
    schedulerTimer = null;
  }
  schedulerRunning = false;
  console.log('[scheduler] Auto-discovery scheduler stopped');
}
