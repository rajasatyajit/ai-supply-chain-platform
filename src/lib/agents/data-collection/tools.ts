import { tool } from 'ai';
import { z } from 'zod';
import { logisticsGraph } from '@/lib/graph/graph';

/**
 * Data collection tools that query REAL graph/DB data.
 * No hardcoded or fabricated data — every result comes from the live logistics graph.
 */

export const fetchMaritimeData = tool({
  description: 'Get maritime route data from the live logistics graph. Returns real edges with mode=maritime, including distance, duration, cost, and risk.',
  inputSchema: z.object({
    region: z.string().optional().describe('Filter by origin facility region'),
    limit: z.number().int().min(1).max(100).default(20).describe('Maximum routes to return'),
  }),
  execute: async (input) => {
    const edges = logisticsGraph.getAllEdges()
      .filter(e => e.mode === 'maritime');

    let filtered = edges;
    if (input.region) {
      const q = input.region.toLowerCase();
      filtered = edges.filter(e => {
        const fromNode = logisticsGraph.getNode(e.fromNodeId);
        return fromNode && fromNode.region.toLowerCase().includes(q);
      });
    }

    // Sort by distance descending (major routes first)
    filtered.sort((a, b) => b.distanceKm - a.distanceKm);

    const routes = filtered.slice(0, input.limit).map(e => {
      const from = logisticsGraph.getNode(e.fromNodeId);
      const to = logisticsGraph.getNode(e.toNodeId);
      return {
        edgeId: e.id,
        from: { id: e.fromNodeId, name: from?.name, region: from?.region, country: from?.country },
        to: { id: e.toNodeId, name: to?.name, region: to?.region, country: to?.country },
        distanceKm: e.distanceKm,
        durationHours: e.currentDurationHours,
        costUsd: e.currentCostUsd,
        riskScore: e.riskScore,
        reliability: e.reliability,
        disrupted: e.activeDisruptions.length > 0,
        disruptions: e.activeDisruptions,
      };
    });

    return {
      source: 'live-logistics-graph',
      region: input.region ?? 'global',
      totalMaritimeRoutes: edges.length,
      returnedRoutes: routes.length,
      routes,
      retrievedAt: new Date().toISOString(),
    };
  },
});

export const fetchPortStatus = tool({
  description: 'Get the current status of seaport facilities from the live logistics graph. Returns real congestion levels, utilization, and processing times.',
  inputSchema: z.object({
    portId: z.string().optional().describe('Specific port facility ID'),
    portName: z.string().optional().describe('Port name to search for'),
    region: z.string().optional().describe('Region to get port statuses for'),
  }),
  execute: async (input) => {
    let nodes = logisticsGraph.getAllNodes().filter(n => n.type === 'seaport');

    if (input.portId) {
      nodes = nodes.filter(n => n.id === input.portId);
    } else if (input.portName) {
      const q = input.portName.toLowerCase();
      nodes = nodes.filter(n => n.name.toLowerCase().includes(q));
    } else if (input.region) {
      const q = input.region.toLowerCase();
      nodes = nodes.filter(n => n.region.toLowerCase().includes(q));
    }

    const ports = nodes.slice(0, 50).map(n => {
      const outEdges = logisticsGraph.getOutgoingEdges(n.id);
      const inEdges = logisticsGraph.getAllEdges().filter(e => e.toNodeId === n.id);
      return {
        id: n.id,
        name: n.name,
        region: n.region,
        country: n.country,
        status: n.status,
        congestionLevel: n.congestionLevel,
        utilization: n.utilization,
        processingTimeHours: n.processingTimeHours,
        capacity: n.capacity,
        outgoingRoutes: outEdges.length,
        incomingRoutes: inEdges.length,
        lat: n.lat,
        lng: n.lng,
      };
    });

    return {
      source: 'live-logistics-graph',
      ports,
      count: ports.length,
      totalSeaports: logisticsGraph.getAllNodes().filter(n => n.type === 'seaport').length,
      retrievedAt: new Date().toISOString(),
    };
  },
});

export const fetchTradeData = tool({
  description: 'Get trade route statistics from the live logistics graph. Aggregates real edge data by region pairs to show trade volumes, distances, and transport modes.',
  inputSchema: z.object({
    originRegion: z.string().optional().describe('Origin region to filter by'),
    destinationRegion: z.string().optional().describe('Destination region to filter by'),
    mode: z.string().optional().describe('Transport mode filter (maritime, air, rail, road)'),
  }),
  execute: async (input) => {
    const edges = logisticsGraph.getAllEdges();
    const nodes = logisticsGraph.getAllNodes();
    const nodeMap = new Map(nodes.map(n => [n.id, n]));

    // Aggregate edges by region pair
    const regionPairs = new Map<string, {
      origin: string;
      destination: string;
      routeCount: number;
      totalDistanceKm: number;
      avgDurationHours: number;
      avgCostUsd: number;
      avgRisk: number;
      modes: Set<string>;
    }>();

    for (const e of edges) {
      const from = nodeMap.get(e.fromNodeId);
      const to = nodeMap.get(e.toNodeId);
      if (!from || !to) continue;

      if (input.originRegion && !from.region.toLowerCase().includes(input.originRegion.toLowerCase())) continue;
      if (input.destinationRegion && !to.region.toLowerCase().includes(input.destinationRegion.toLowerCase())) continue;
      if (input.mode && e.mode !== input.mode) continue;

      const key = `${from.region}→${to.region}`;
      const existing = regionPairs.get(key);
      if (existing) {
        existing.routeCount++;
        existing.totalDistanceKm += e.distanceKm;
        existing.avgDurationHours += e.currentDurationHours;
        existing.avgCostUsd += e.currentCostUsd;
        existing.avgRisk += e.riskScore;
        existing.modes.add(e.mode);
      } else {
        regionPairs.set(key, {
          origin: from.region,
          destination: to.region,
          routeCount: 1,
          totalDistanceKm: e.distanceKm,
          avgDurationHours: e.currentDurationHours,
          avgCostUsd: e.currentCostUsd,
          avgRisk: e.riskScore,
          modes: new Set([e.mode]),
        });
      }
    }

    // Compute averages and sort by route count
    const tradeRoutes = [...regionPairs.values()]
      .map(r => ({
        origin: r.origin,
        destination: r.destination,
        routeCount: r.routeCount,
        totalDistanceKm: Math.round(r.totalDistanceKm),
        avgDurationHours: Math.round(r.avgDurationHours / r.routeCount * 10) / 10,
        avgCostUsd: Math.round(r.avgCostUsd / r.routeCount),
        avgRiskScore: Math.round(r.avgRisk / r.routeCount * 100) / 100,
        transportModes: [...r.modes],
      }))
      .sort((a, b) => b.routeCount - a.routeCount)
      .slice(0, 30);

    return {
      source: 'live-logistics-graph',
      tradeRoutes,
      totalRoutesAnalyzed: edges.length,
      uniqueRegionPairs: regionPairs.size,
      retrievedAt: new Date().toISOString(),
    };
  },
});

export const dataCollectionTools = {
  fetchMaritimeData,
  fetchPortStatus,
  fetchTradeData,
} as const;
