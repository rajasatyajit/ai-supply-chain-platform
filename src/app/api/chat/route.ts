import { ToolLoopAgent, stepCountIs, tool, createAgentUIStreamResponse } from 'ai';
import { z } from 'zod';
import { logisticsGraph } from '@/lib/graph/graph';
import { eventBus } from '@/lib/events/bus';
import { seedGraph } from '@/lib/graph/seed';
import { getDefaultModel } from '@/lib/ai/provider';
import { incrementUsage } from '@/lib/billing/usage';
import { runDiscoverySwarm } from '@/lib/discovery/swarm-bridge';
import { inferEdges } from '@/lib/discovery/edge-inference';
import { getDbGraphStats } from '@/lib/graph/db-repository';
import { prisma } from '@/lib/db/client';

seedGraph();

const supplyChainAgent = new ToolLoopAgent({
  model: getDefaultModel(),
  instructions: `You are a Supply Chain Intelligence Assistant powered by local AI. You help users understand global logistics, find optimal shipping routes, monitor disruptions, and assess supply chain risks.

You have access to a live logistics graph populated by real-world data from OpenStreetMap and OurAirports. You can also trigger discovery of new facilities and infer routes between them.

CRITICAL RULES:
1. When users ask to "discover" or "find" facilities, call the triggerDiscovery tool immediately. After calling it, ALWAYS report the runId from the tool result to the user so they can track it.
2. When users ask to "check status" or "how's the discovery going", call checkDiscoveryStatus. If you have a runId from a previous triggerDiscovery call in this conversation, use it automatically — NEVER ask the user for a runId that you already received from a tool call.
3. When users want to connect discovered facilities or create routes, call inferEdges.
4. Always provide specific data when available. When recommending routes, explain the trade-offs between time, cost, and risk.
5. After discovery completes, proactively suggest running inferEdges to connect the new facilities.
6. Use tools to answer questions — do not make up data or speculate when you can call a tool.`,
  tools: {
    getGraphOverview: tool({
      description: 'Get an overview of the logistics network - node/edge counts, breakdown by type and source',
      inputSchema: z.object({}),
      execute: async () => {
        const stats = logisticsGraph.getStats();
        const nodes = logisticsGraph.getAllNodes();
        const regions = [...new Set(nodes.map(n => n.region))];
        try {
          const dbStats = await getDbGraphStats();
          return { ...stats, regions, facilityTypes: [...new Set(nodes.map(n => n.type))], database: dbStats };
        } catch {
          return { ...stats, regions, facilityTypes: [...new Set(nodes.map(n => n.type))] };
        }
      },
    }),
    listFacilities: tool({
      description: 'List logistics facilities, optionally filtered by region or type',
      inputSchema: z.object({
        region: z.string().optional().describe('Filter by region'),
        type: z.string().optional().describe('Filter by facility type'),
        limit: z.number().int().min(1).max(200).default(50).describe('Max results'),
      }),
      execute: async ({ region, type, limit }) => {
        let nodes = logisticsGraph.getAllNodes();
        if (region) nodes = nodes.filter(n => n.region.toLowerCase().includes(region.toLowerCase()));
        if (type) nodes = nodes.filter(n => n.type === type);
        return {
          total: nodes.length,
          facilities: nodes.slice(0, limit).map(n => ({
            id: n.id, name: n.name, type: n.type, region: n.region, country: n.country,
            status: n.status, congestion: n.congestionLevel, utilization: n.utilization,
          })),
        };
      },
    }),
    getFacilityDetails: tool({
      description: 'Get detailed information about a specific facility including its connections',
      inputSchema: z.object({
        facilityId: z.string().describe('The facility node ID'),
      }),
      execute: async ({ facilityId }) => {
        const node = logisticsGraph.getNode(facilityId);
        if (!node) return { error: `Facility not found: ${facilityId}` };
        const edges = logisticsGraph.getOutgoingEdges(facilityId);
        return {
          ...node,
          connections: edges.map(e => ({
            to: e.toNodeId,
            toName: logisticsGraph.getNode(e.toNodeId)?.name,
            mode: e.mode,
            distance: e.distanceKm,
            duration: e.currentDurationHours,
            cost: e.currentCostUsd,
            risk: e.riskScore,
          })),
        };
      },
    }),
    findRoute: tool({
      description: 'Find optimal routes between two facilities, optionally through intermediate stops (waypoints). Without waypoints, returns k-shortest alternative routes. With waypoints, computes an optimal multi-stop route through each stop in order.',
      inputSchema: z.object({
        origin: z.string().describe('Origin facility ID or name'),
        destination: z.string().describe('Destination facility ID or name'),
        waypoints: z.array(z.string()).default([]).describe('Ordered intermediate stop IDs or names'),
        optimizeFor: z.enum(['time', 'cost', 'risk', 'balanced']).default('balanced'),
        alternatives: z.number().int().min(1).max(5).default(3),
      }),
      execute: async ({ origin, destination, waypoints, optimizeFor, alternatives }) => {
        // Resolve names to IDs via fuzzy match
        const allStops = [origin, ...waypoints, destination];
        const allNodes = logisticsGraph.getAllNodes();
        const resolved = allStops.map(id => {
          if (logisticsGraph.getNode(id)) return id;
          const match = allNodes.find(n => n.name.toLowerCase() === id.toLowerCase());
          return match ? match.id : id;
        });
        const missing = resolved.filter(id => !logisticsGraph.getNode(id));
        if (missing.length > 0) return { error: `Facilities not found: ${missing.join(', ')}` };

        const resolvedOrigin = resolved[0];
        const resolvedDest = resolved[resolved.length - 1];
        const resolvedWaypoints = resolved.slice(1, -1);

        if (resolvedWaypoints.length > 0) {
          const result = logisticsGraph.findMultiStopRoute(resolvedOrigin, resolvedDest, resolvedWaypoints, optimizeFor);
          if (!result) return { error: 'No multi-stop route found. One or more segments may be unconnected.' };
          return {
            type: 'multi-stop',
            stops: result.stops.map(id => ({ id, name: logisticsGraph.getNode(id)?.name ?? id })),
            segments: result.segments.length,
            totalDurationHours: result.totalDurationHours,
            totalCostUsd: result.totalCostUsd,
            totalDistanceKm: result.totalDistanceKm,
            overallRisk: result.overallRisk,
            reliability: result.reliability,
          };
        }

        const routes = logisticsGraph.findKShortestPaths(resolvedOrigin, resolvedDest, alternatives, optimizeFor);
        if (routes.length === 0) return { error: 'No route found' };
        return {
          type: 'direct',
          recommended: routes[0],
          alternatives: routes.slice(1),
          originName: logisticsGraph.getNode(resolvedOrigin)?.name,
          destName: logisticsGraph.getNode(resolvedDest)?.name,
        };
      },
    }),
    getRecentDisruptions: tool({
      description: 'Get recent disruption events',
      inputSchema: z.object({
        limit: z.number().int().min(1).max(50).default(10),
      }),
      execute: async ({ limit }) => {
        const events = eventBus.getEventsByType('disruption.detected', limit);
        return events.map(e => ({ id: e.id, timestamp: e.timestamp, source: e.source, payload: e.payload }));
      },
    }),
    triggerDiscovery: tool({
      description: 'Trigger discovery of real-world logistics facilities using the agent swarm (7 gemma4 AI agents) and direct API ingestion from OpenStreetMap/OurAirports. The swarm analyses, verifies, and scores data quality while the runner ingests facilities into the database. Automatically infers routes between discovered facilities when done. Runs in background, returns a run ID.',
      inputSchema: z.object({
        facilityType: z.enum(['seaport', 'airport', 'rail_terminal', 'warehouse', 'factory', 'granary', 'all']).describe('Type of facility to discover'),
        region: z.string().optional().describe('Region name (e.g., "Southeast Asia", "Western Europe"). If omitted, searches all regions.'),
        source: z.enum(['overpass', 'ourairports', 'all']).default('all').describe('Data source'),
        limit: z.number().int().min(1).max(10000).default(1000).describe('Max facilities to discover'),
      }),
      execute: async ({ facilityType, region, source, limit }) => {
        const run = await prisma.discoveryRun.create({
          data: {
            source,
            region: region ?? null,
            facilityType,
            status: 'running',
          },
        });

        // Launch the full swarm + runner pipeline in the background
        runDiscoverySwarm(run.id, { facilityType, region, source, limit }).catch(async (err) => {
          console.error(`[triggerDiscovery] Fatal error in swarm pipeline:`, err);
          await prisma.discoveryRun.update({
            where: { id: run.id },
            data: {
              status: 'failed',
              error: err instanceof Error ? err.message : String(err),
              completedAt: new Date(),
            },
          });
        });

        return {
          runId: run.id,
          status: 'started',
          message: `Discovery swarm launched for ${facilityType} facilities${region ? ` in ${region}` : ' globally'}. The DATA_COLLECTION swarm (7 gemma4 agents: coordinator, research, analysis, verification, critic, synthesis, QA) is now running alongside the Overpass/OurAirports data ingestion pipeline. Run ID: ${run.id}`,
        };
      },
    }),
    checkDiscoveryStatus: tool({
      description: 'Check the status of a discovery run. If no runId is provided, returns the most recent discovery run.',
      inputSchema: z.object({
        runId: z.string().optional().describe('The discovery run ID to check. If omitted, returns the most recent run.'),
      }),
      execute: async ({ runId }) => {
        let run;
        if (runId) {
          run = await prisma.discoveryRun.findUnique({ where: { id: runId } });
        } else {
          run = await prisma.discoveryRun.findFirst({ orderBy: { startedAt: 'desc' } });
        }
        if (!run) return { error: 'No discovery runs found' };
        return {
          runId: run.id,
          status: run.status,
          facilityType: run.facilityType,
          region: run.region,
          nodesFound: run.nodesFound,
          nodesCreated: run.nodesCreated,
          startedAt: run.startedAt,
          completedAt: run.completedAt,
          error: run.error,
        };
      },
    }),
    inferEdges: tool({
      description: 'Infer and create routes/edges between discovered facilities based on proximity and type. Connects seaports via maritime lanes, airports via air routes, and inland facilities via road/rail.',
      inputSchema: z.object({
        region: z.string().optional().describe('Only infer edges for facilities in this region'),
        maxDistanceKm: z.number().optional().describe('Maximum distance for edge creation (default varies by type)'),
      }),
      execute: async ({ region, maxDistanceKm }) => {
        const result = await inferEdges({ region, maxDistanceKm });
        return {
          ...result,
          message: `Inferred ${result.created} new edges${region ? ` in ${region}` : ''} (${result.skipped} skipped).`,
        };
      },
    }),
  },
  stopWhen: stepCountIs(15),
});

export async function POST(request: Request): Promise<Response> {
  const userId = request.headers.get('x-user-id') || 'dev-user';

  // Usage tracking — skip if no subscription exists (dev mode)
  try {
    const usageCheck = await incrementUsage(userId, 'apiCalls');
    if (!usageCheck.allowed) {
      return Response.json(
        { error: 'Usage limit reached', current: usageCheck.current, limit: usageCheck.limit },
        { status: 429 }
      );
    }
  } catch {
    // No subscription record — allow in development
    console.log(`[chat] No subscription for ${userId}, allowing request (dev mode)`);
  }

  const { messages } = await request.json();
  return createAgentUIStreamResponse({ agent: supplyChainAgent, uiMessages: messages });
}
