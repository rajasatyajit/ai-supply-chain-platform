import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { logisticsGraph } from '@/lib/graph/graph';
import { eventBus } from '@/lib/events/bus';
import { v4 as uuidv4 } from 'uuid';
import { detectDisruptions } from '@/lib/disruptions/detector';

export function createSupplyChainMcpServer(): McpServer {
  const server = new McpServer(
    { name: 'supply-chain-intelligence', version: '1.0.0' },
    { capabilities: { tools: {}, resources: {} } }
  );

  // --- TOOLS ---

  server.registerTool('get_disruptions', {
    title: 'Get Active Disruptions',
    description: 'Retrieve current supply chain disruptions, optionally filtered by region or severity',
    inputSchema: {
      region: z.string().optional().describe('Filter by region name'),
      severity: z.enum(['low', 'medium', 'high', 'critical']).optional().describe('Filter by minimum severity'),
      limit: z.number().int().min(1).max(100).default(20).describe('Maximum number of results'),
    },
  }, async (args) => {
    const events = eventBus.getEventsByType('disruption.detected', args.limit ?? 20);
    const disruptions = events.map(e => e.payload);
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({ disruptions, count: disruptions.length, timestamp: new Date().toISOString() }, null, 2) }],
    };
  });

  server.registerTool('compute_route', {
    title: 'Compute Optimal Route',
    description: 'Find the optimal logistics route between two facilities, optionally through intermediate waypoints. Considers current disruptions and constraints. Without waypoints returns k-shortest alternatives; with waypoints computes optimal multi-stop route.',
    inputSchema: {
      origin: z.string().describe('Origin facility node ID'),
      destination: z.string().describe('Destination facility node ID'),
      waypoints: z.array(z.string()).default([]).describe('Ordered intermediate stop node IDs'),
      optimizeFor: z.enum(['time', 'cost', 'risk', 'balanced']).default('balanced').describe('Optimization objective'),
      alternatives: z.number().int().min(1).max(5).default(3).describe('Number of alternative routes (direct mode only)'),
    },
  }, async (args) => {
    const wp = args.waypoints ?? [];

    if (wp.length > 0) {
      const result = logisticsGraph.findMultiStopRoute(
        args.origin, args.destination, wp, args.optimizeFor ?? 'balanced'
      );
      if (!result) {
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ error: 'No multi-stop route found', origin: args.origin, destination: args.destination, waypoints: wp }) }],
        };
      }
      const stopDetails = result.stops.map(id => {
        const node = logisticsGraph.getNode(id);
        return { id, name: node?.name ?? id, type: node?.type, region: node?.region };
      });
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({
          type: 'multi-stop',
          stopDetails,
          segments: result.segments.length,
          totalDurationHours: result.totalDurationHours,
          totalCostUsd: result.totalCostUsd,
          totalDistanceKm: result.totalDistanceKm,
          overallRisk: result.overallRisk,
          reliability: result.reliability,
          score: result.score,
          computedAt: new Date().toISOString(),
        }, null, 2) }],
      };
    }

    const routes = logisticsGraph.findKShortestPaths(
      args.origin,
      args.destination,
      args.alternatives ?? 3,
      args.optimizeFor ?? 'balanced'
    );

    if (routes.length === 0) {
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ error: 'No route found between the specified facilities', origin: args.origin, destination: args.destination }) }],
      };
    }

    const response = {
      type: 'direct',
      recommended: routes[0],
      alternatives: routes.slice(1),
      routeCount: routes.length,
      computedAt: new Date().toISOString(),
    };

    return {
      content: [{ type: 'text' as const, text: JSON.stringify(response, null, 2) }],
    };
  });

  server.registerTool('predict_disruptions', {
    title: 'Predict Future Disruptions',
    description: 'Forecast potential supply chain disruptions for a given region and time horizon',
    inputSchema: {
      region: z.string().optional().describe('Region to forecast'),
      timeHorizonDays: z.number().int().min(1).max(90).default(14).describe('Forecast horizon in days'),
      riskThreshold: z.number().min(0).max(1).default(0.3).describe('Minimum risk probability to include'),
    },
  }, async (args) => {
    // Real disruption analysis from the live graph and database
    const disruptions = await detectDisruptions();

    // Filter by region if specified
    let filtered = disruptions;
    if (args.region) {
      const q = args.region.toLowerCase();
      filtered = disruptions.filter(d => d.region.toLowerCase().includes(q));
    }

    // Map severity to a risk probability for threshold filtering
    const severityProbability: Record<string, number> = {
      critical: 0.9,
      high: 0.7,
      medium: 0.5,
      low: 0.3,
    };

    const predictions = filtered
      .map(d => ({
        id: d.id,
        category: d.type,
        title: d.title,
        description: d.description,
        probability: severityProbability[d.severity] ?? 0.5,
        severity: d.severity,
        region: d.region,
        affectedNodes: d.affectedNodes,
        affectedEdges: d.affectedEdges,
        detectedAt: d.detectedAt.toISOString(),
        metadata: d.metadata,
      }))
      .filter(p => p.probability >= (args.riskThreshold ?? 0.3));

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({
        predictions,
        totalDisruptions: disruptions.length,
        filteredCount: predictions.length,
        region: args.region ?? 'global',
        timeHorizonDays: args.timeHorizonDays,
        generatedAt: new Date().toISOString(),
        source: 'live-graph-analysis',
      }, null, 2) }],
    };
  });

  server.registerTool('facility_status', {
    title: 'Get Facility Status',
    description: 'Get the operational status of a logistics facility (port, airport, distribution center)',
    inputSchema: {
      facilityId: z.string().describe('Facility node ID'),
    },
  }, async (args) => {
    const node = logisticsGraph.getNode(args.facilityId);
    if (!node) {
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ error: `Facility not found: ${args.facilityId}` }) }],
      };
    }

    const connections = logisticsGraph.getOutgoingEdges(args.facilityId);
    return {
      content: [{ type: 'text' as const, text: JSON.stringify({
        facility: node,
        connectionCount: connections.length,
        connections: connections.map(e => ({
          to: e.toNodeId,
          mode: e.mode,
          durationHours: e.currentDurationHours,
          riskScore: e.riskScore,
          disruptions: e.activeDisruptions,
        })),
      }, null, 2) }],
    };
  });

  server.registerTool('simulate_disruption', {
    title: 'Simulate Route Disruption',
    description: 'Simulate the impact of a disruption on routes and find alternatives',
    inputSchema: {
      affectedEdgeIds: z.array(z.string()).describe('Edge IDs affected by the disruption'),
      penaltyMultiplier: z.number().min(1).max(10).default(2).describe('How much worse affected routes become'),
      origin: z.string().describe('Route origin to test'),
      destination: z.string().describe('Route destination to test'),
    },
  }, async (args) => {
    // Get routes before disruption
    const routesBefore = logisticsGraph.findKShortestPaths(args.origin, args.destination, 3, 'balanced');

    // Apply temporary disruption
    const disruptionId = `sim-${uuidv4().slice(0, 8)}`;
    logisticsGraph.applyDisruption(disruptionId, args.affectedEdgeIds, args.penaltyMultiplier ?? 2);

    // Get routes after disruption
    const routesAfter = logisticsGraph.findKShortestPaths(args.origin, args.destination, 3, 'balanced');

    // Resolve simulation
    logisticsGraph.resolveDisruption(disruptionId);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({
        simulation: {
          before: { routeCount: routesBefore.length, bestScore: routesBefore[0]?.score },
          after: { routeCount: routesAfter.length, bestScore: routesAfter[0]?.score },
          impact: routesBefore[0] && routesAfter[0]
            ? { scoreIncrease: routesAfter[0].score - routesBefore[0].score, durationIncreaseHours: routesAfter[0].totalDurationHours - routesBefore[0].totalDurationHours }
            : null,
        },
        routesBefore,
        routesAfter,
      }, null, 2) }],
    };
  });

  server.registerTool('graph_overview', {
    title: 'Logistics Network Overview',
    description: 'Get an overview of the global logistics graph including node/edge counts and statistics',
    inputSchema: {},
  }, async () => {
    const stats = logisticsGraph.getStats();
    const nodes = logisticsGraph.getAllNodes();
    const nodesByType = new Map<string, number>();
    const nodesByStatus = new Map<string, number>();
    const nodesByRegion = new Map<string, number>();

    for (const node of nodes) {
      nodesByType.set(node.type, (nodesByType.get(node.type) ?? 0) + 1);
      nodesByStatus.set(node.status, (nodesByStatus.get(node.status) ?? 0) + 1);
      nodesByRegion.set(node.region, (nodesByRegion.get(node.region) ?? 0) + 1);
    }

    return {
      content: [{ type: 'text' as const, text: JSON.stringify({
        ...stats,
        nodesByType: Object.fromEntries(nodesByType),
        nodesByStatus: Object.fromEntries(nodesByStatus),
        nodesByRegion: Object.fromEntries(nodesByRegion),
        timestamp: new Date().toISOString(),
      }, null, 2) }],
    };
  });

  // --- RESOURCES ---

  server.registerResource(
    'logistics-graph-stats',
    'supply-chain://graph/stats',
    { description: 'Current logistics graph statistics' },
    async () => ({
      contents: [{
        uri: 'supply-chain://graph/stats',
        mimeType: 'application/json',
        text: JSON.stringify(logisticsGraph.getStats()),
      }],
    })
  );

  server.registerResource(
    'active-disruptions',
    'supply-chain://disruptions/active',
    { description: 'Currently active disruptions' },
    async () => {
      const events = eventBus.getEventsByType('disruption.detected', 50);
      return {
        contents: [{
          uri: 'supply-chain://disruptions/active',
          mimeType: 'application/json',
          text: JSON.stringify(events.map(e => e.payload)),
        }],
      };
    }
  );

  return server;
}
