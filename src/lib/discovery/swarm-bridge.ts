import { v4 as uuidv4 } from 'uuid';
import { prisma } from '@/lib/db/client';
import { runDiscovery } from './runner';
import { inferEdges } from './edge-inference';
import { runDataCollectionPipeline } from '@/app/workflows/data-collection';
import { eventBus } from '@/lib/events/bus';

interface SwarmDiscoveryInput {
  facilityType: string;
  region?: string;
  source: string;
  limit: number;
}

/**
 * Launches a full discovery pipeline:
 * 1. Kicks off the DATA_COLLECTION swarm (7 gemma4 agents with real API tools)
 * 2. Runs the direct discovery runner in parallel (Overpass/OurAirports → DB)
 * 3. After discovery completes, infers edges between new facilities
 * 4. Updates the DiscoveryRun record with progress throughout
 *
 * The swarm provides AI-driven analysis, verification, and quality scoring.
 * The runner provides deterministic data ingestion.
 * Both run concurrently for maximum throughput.
 */
export async function runDiscoverySwarm(
  runId: string,
  input: SwarmDiscoveryInput
): Promise<void> {
  const correlationId = uuidv4();

  console.log(`[discovery-swarm:${runId}] Starting swarm + runner pipeline for ${input.facilityType} in ${input.region ?? 'all regions'}`);

  await prisma.discoveryRun.update({
    where: { id: runId },
    data: { status: 'running' },
  });

  // Track results from both paths
  let swarmCompleted = false;
  let runnerCompleted = false;
  let swarmError: string | null = null;
  let runnerError: string | null = null;

  // 1. Launch the DATA_COLLECTION swarm (gemma4 agents with real discovery tools)
  const swarmPromise = (async () => {
    try {
      console.log(`[discovery-swarm:${runId}] Launching DATA_COLLECTION swarm...`);
      await runDataCollectionPipeline(
        input.region ? [input.region] : undefined,
        correlationId
      );
      swarmCompleted = true;
      console.log(`[discovery-swarm:${runId}] Swarm completed successfully`);
    } catch (err) {
      swarmError = err instanceof Error ? err.message : String(err);
      console.error(`[discovery-swarm:${runId}] Swarm failed:`, swarmError);
    }
  })();

  // 2. Run the deterministic discovery runner in parallel (direct API → DB)
  const REGION_BBOXES: Record<string, { south: number; west: number; north: number; east: number }> = {
    'East Asia':        { south: 20, west: 100, north: 55, east: 145 },
    'Southeast Asia':   { south: -11, west: 95, north: 21, east: 140 },
    'South Asia':       { south: 5, west: 60, north: 38, east: 98 },
    'Middle East':      { south: 12, west: 32, north: 42, east: 63 },
    'Western Europe':   { south: 36, west: -10, north: 60, east: 15 },
    'Eastern Europe':   { south: 42, west: 15, north: 72, east: 60 },
    'North Africa':     { south: 15, west: -18, north: 38, east: 40 },
    'Sub-Saharan Africa':{ south: -35, west: -20, north: 15, east: 52 },
    'North America':    { south: 15, west: -170, north: 72, east: -50 },
    'South America':    { south: -56, west: -82, north: 13, east: -34 },
    'Oceania':          { south: -48, west: 110, north: -8, east: 180 },
    'Central Asia':     { south: 35, west: 50, north: 56, east: 88 },
  };

  const regionBbox = input.region ? REGION_BBOXES[input.region] : undefined;

  const runnerPromise = (async () => {
    try {
      console.log(`[discovery-swarm:${runId}] Launching discovery runner (Overpass/OurAirports)...`);
      await runDiscovery(runId, {
        source: input.source,
        facilityType: input.facilityType,
        region: input.region ? { name: input.region, bbox: regionBbox } : undefined,
        limit: input.limit,
      });
      runnerCompleted = true;
      console.log(`[discovery-swarm:${runId}] Runner completed successfully`);
    } catch (err) {
      runnerError = err instanceof Error ? err.message : String(err);
      console.error(`[discovery-swarm:${runId}] Runner failed:`, runnerError);
    }
  })();

  // Wait for both to finish
  await Promise.allSettled([swarmPromise, runnerPromise]);

  // 3. Infer edges between discovered facilities
  try {
    console.log(`[discovery-swarm:${runId}] Inferring edges...`);
    const edgeResult = await inferEdges({ region: input.region });
    console.log(`[discovery-swarm:${runId}] Inferred ${edgeResult.created} edges`);
  } catch (err) {
    console.error(`[discovery-swarm:${runId}] Edge inference failed:`, err);
  }

  // 4. Update final status
  const finalStatus = runnerCompleted ? 'completed' : 'failed';
  const errors = [
    swarmError ? `Swarm: ${swarmError}` : null,
    runnerError ? `Runner: ${runnerError}` : null,
  ].filter(Boolean).join('; ');

  await prisma.discoveryRun.update({
    where: { id: runId },
    data: {
      status: finalStatus,
      error: errors || null,
      completedAt: new Date(),
    },
  });

  // 5. Publish completion event
  const run = await prisma.discoveryRun.findUnique({ where: { id: runId } });
  await eventBus.publish({
    id: uuidv4(),
    type: 'discovery.completed',
    timestamp: new Date(),
    source: 'discovery-swarm',
    payload: {
      runId,
      status: finalStatus,
      nodesFound: run?.nodesFound ?? 0,
      nodesCreated: run?.nodesCreated ?? 0,
      swarmCompleted,
      runnerCompleted,
      errors: errors || null,
    },
    correlationId,
  });

  console.log(`[discovery-swarm:${runId}] Pipeline complete: status=${finalStatus}, swarm=${swarmCompleted}, runner=${runnerCompleted}`);
}
