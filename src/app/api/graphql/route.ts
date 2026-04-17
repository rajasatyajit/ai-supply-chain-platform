import { createSchema, createYoga } from 'graphql-yoga';
import { logisticsGraph } from '@/lib/graph/graph';
import { eventBus } from '@/lib/events/bus';
import { seedGraph } from '@/lib/graph/seed';
import { swarmObservability } from '@/lib/swarm/observability';

seedGraph();

const schema = createSchema({
  typeDefs: /* GraphQL */ `
    type Query {
      facilities(region: String, type: String): [Facility!]!
      facility(id: String!): Facility
      route(origin: String!, destination: String!, waypoints: [String!], optimizeFor: OptimizeFor): RouteResult
      disruptions(limit: Int): [DisruptionEvent!]!
      graphStats: GraphStats!
      systemHealth: SystemHealth!
    }

    enum OptimizeFor {
      time
      cost
      risk
      balanced
    }

    type Facility {
      id: String!
      name: String!
      type: String!
      lat: Float!
      lng: Float!
      region: String!
      country: String!
      status: String!
      congestionLevel: Float!
      processingTimeHours: Float!
      capacity: Float!
      utilization: Float!
      connections: [Connection!]!
    }

    type Connection {
      toNodeId: String!
      toNodeName: String
      mode: String!
      distanceKm: Float!
      durationHours: Float!
      costUsd: Float!
      riskScore: Float!
      activeDisruptions: [String!]!
    }

    type RouteResult {
      type: String!
      recommended: RoutePath
      alternatives: [RoutePath!]!
      multiStopRoute: MultiStopRoute
      computedAt: String!
    }

    type StopDetail {
      id: String!
      name: String!
      type: String
      region: String
    }

    type MultiStopRoute {
      stops: [StopDetail!]!
      segments: Int!
      totalDurationHours: Float!
      totalCostUsd: Float!
      totalDistanceKm: Float!
      overallRisk: Float!
      reliability: Float!
      score: Float!
    }

    type RoutePath {
      nodeIds: [String!]!
      edgeIds: [String!]!
      totalDurationHours: Float!
      totalCostUsd: Float!
      totalDistanceKm: Float!
      overallRisk: Float!
      reliability: Float!
      score: Float!
    }

    type DisruptionEvent {
      id: String!
      type: String!
      source: String!
      timestamp: String!
      payload: String!
    }

    type GraphStats {
      nodeCount: Int!
      edgeCount: Int!
      avgDegree: Float!
    }

    type SystemHealth {
      status: String!
      swarmMetricsCount: Int!
      recentEventCount: Int!
      graphNodeCount: Int!
      graphEdgeCount: Int!
    }
  `,
  resolvers: {
    Query: {
      facilities: (_root, args: { region?: string; type?: string }) => {
        let nodes = logisticsGraph.getAllNodes();
        if (args.region) nodes = nodes.filter(n => n.region === args.region);
        if (args.type) nodes = nodes.filter(n => n.type === args.type);
        return nodes.map(n => ({
          ...n,
          connections: logisticsGraph.getOutgoingEdges(n.id).map(e => ({
            toNodeId: e.toNodeId,
            toNodeName: logisticsGraph.getNode(e.toNodeId)?.name,
            mode: e.mode,
            distanceKm: e.distanceKm,
            durationHours: e.currentDurationHours,
            costUsd: e.currentCostUsd,
            riskScore: e.riskScore,
            activeDisruptions: e.activeDisruptions,
          })),
        }));
      },
      facility: (_root, args: { id: string }) => {
        const n = logisticsGraph.getNode(args.id);
        if (!n) return null;
        return {
          ...n,
          connections: logisticsGraph.getOutgoingEdges(n.id).map(e => ({
            toNodeId: e.toNodeId,
            toNodeName: logisticsGraph.getNode(e.toNodeId)?.name,
            mode: e.mode,
            distanceKm: e.distanceKm,
            durationHours: e.currentDurationHours,
            costUsd: e.currentCostUsd,
            riskScore: e.riskScore,
            activeDisruptions: e.activeDisruptions,
          })),
        };
      },
      route: (_root, args: { origin: string; destination: string; waypoints?: string[]; optimizeFor?: 'time' | 'cost' | 'risk' | 'balanced' }) => {
        const wp = args.waypoints ?? [];
        const opt = args.optimizeFor ?? 'balanced';

        if (wp.length > 0) {
          const result = logisticsGraph.findMultiStopRoute(args.origin, args.destination, wp, opt);
          if (!result) return { type: 'multi-stop', recommended: null, alternatives: [], multiStopRoute: null, computedAt: new Date().toISOString() };
          const stopDetails = result.stops.map(id => {
            const node = logisticsGraph.getNode(id);
            return { id, name: node?.name ?? id, type: node?.type, region: node?.region };
          });
          return {
            type: 'multi-stop',
            recommended: null,
            alternatives: [],
            multiStopRoute: {
              stops: stopDetails,
              segments: result.segments.length,
              totalDurationHours: result.totalDurationHours,
              totalCostUsd: result.totalCostUsd,
              totalDistanceKm: result.totalDistanceKm,
              overallRisk: result.overallRisk,
              reliability: result.reliability,
              score: result.score,
            },
            computedAt: new Date().toISOString(),
          };
        }

        const routes = logisticsGraph.findKShortestPaths(args.origin, args.destination, 3, opt);
        return {
          type: 'direct',
          recommended: routes[0] ?? null,
          alternatives: routes.slice(1),
          multiStopRoute: null,
          computedAt: new Date().toISOString(),
        };
      },
      disruptions: (_root, args: { limit?: number }) => {
        return eventBus.getEventsByType('disruption.detected', args.limit ?? 20).map(e => ({
          id: e.id,
          type: e.type,
          source: e.source,
          timestamp: e.timestamp.toISOString(),
          payload: JSON.stringify(e.payload),
        }));
      },
      graphStats: () => logisticsGraph.getStats(),
      systemHealth: () => {
        const stats = logisticsGraph.getStats();
        const metrics = swarmObservability.getAllMetrics();
        const events = eventBus.getRecentEvents(100);
        return {
          status: 'operational',
          swarmMetricsCount: metrics.length,
          recentEventCount: events.length,
          graphNodeCount: stats.nodeCount,
          graphEdgeCount: stats.edgeCount,
        };
      },
    },
  },
});

const yoga = createYoga({ schema, graphqlEndpoint: '/api/graphql' });

export async function GET(request: Request): Promise<Response> {
  return yoga.handle(request);
}

export async function POST(request: Request): Promise<Response> {
  const userId = request.headers.get('x-user-id');
  if (userId) {
    const { incrementUsage } = await import('@/lib/billing/usage');
    const check = await incrementUsage(userId, 'apiCalls');
    if (!check.allowed) {
      return Response.json(
        { error: 'Usage limit reached', current: check.current, limit: check.limit },
        { status: 429 }
      );
    }
  }
  return yoga.handle(request);
}
