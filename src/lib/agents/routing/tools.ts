import { tool } from 'ai';
import { z } from 'zod';
import { logisticsGraph } from '@/lib/graph/graph';

export const computeRoute = tool({
  description: 'Find the shortest/optimal path between two nodes in the logistics graph, optimizing for time, cost, risk, or a balanced objective.',
  inputSchema: z.object({
    origin: z.string().describe('Origin node ID in the logistics graph'),
    destination: z.string().describe('Destination node ID in the logistics graph'),
    optimizeFor: z.enum(['time', 'cost', 'risk', 'balanced']).default('balanced').describe('Optimization objective'),
    avoidNodes: z.array(z.string()).optional().describe('Node IDs to avoid'),
    avoidEdges: z.array(z.string()).optional().describe('Edge IDs to avoid'),
    maxDurationHours: z.number().min(0).optional().describe('Maximum acceptable duration in hours'),
    maxCostUsd: z.number().min(0).optional().describe('Maximum acceptable cost in USD'),
  }),
  execute: async (input) => {
    const constraints = {
      maxDurationHours: input.maxDurationHours,
      maxCostUsd: input.maxCostUsd,
      avoidNodes: input.avoidNodes ? new Set(input.avoidNodes) : undefined,
      avoidEdges: input.avoidEdges ? new Set(input.avoidEdges) : undefined,
    };

    const result = logisticsGraph.findShortestPath(
      input.origin,
      input.destination,
      input.optimizeFor,
      constraints
    );

    if (!result) {
      return {
        found: false,
        origin: input.origin,
        destination: input.destination,
        message: 'No viable path found between the specified nodes with the given constraints.',
        computedAt: new Date().toISOString(),
      };
    }

    return {
      found: true,
      origin: input.origin,
      destination: input.destination,
      optimizeFor: input.optimizeFor,
      path: {
        nodeIds: result.nodeIds,
        edgeIds: result.edgeIds,
        totalDurationHours: result.totalDurationHours,
        totalCostUsd: result.totalCostUsd,
        totalDistanceKm: result.totalDistanceKm,
        overallRisk: result.overallRisk,
        reliability: result.reliability,
        score: result.score,
      },
      computedAt: new Date().toISOString(),
    };
  },
});

export const computeAlternativeRoutes = tool({
  description: 'Find multiple alternative routes (k-shortest paths) between two nodes, providing options with different trade-offs.',
  inputSchema: z.object({
    origin: z.string().describe('Origin node ID'),
    destination: z.string().describe('Destination node ID'),
    k: z.number().int().min(2).max(10).default(3).describe('Number of alternative routes to compute'),
    optimizeFor: z.enum(['time', 'cost', 'risk', 'balanced']).default('balanced').describe('Optimization objective'),
    avoidNodes: z.array(z.string()).optional().describe('Node IDs to avoid'),
    avoidEdges: z.array(z.string()).optional().describe('Edge IDs to avoid'),
  }),
  execute: async (input) => {
    const constraints = {
      avoidNodes: input.avoidNodes ? new Set(input.avoidNodes) : undefined,
      avoidEdges: input.avoidEdges ? new Set(input.avoidEdges) : undefined,
    };

    const results = logisticsGraph.findKShortestPaths(
      input.origin,
      input.destination,
      input.k,
      input.optimizeFor,
      constraints
    );

    return {
      origin: input.origin,
      destination: input.destination,
      routesFound: results.length,
      routes: results.map((r, i) => ({
        rank: i + 1,
        nodeIds: r.nodeIds,
        edgeIds: r.edgeIds,
        totalDurationHours: r.totalDurationHours,
        totalCostUsd: r.totalCostUsd,
        totalDistanceKm: r.totalDistanceKm,
        overallRisk: r.overallRisk,
        reliability: r.reliability,
        score: r.score,
      })),
      computedAt: new Date().toISOString(),
    };
  },
});

export const evaluateRouteRisk = tool({
  description: 'Assess the risk profile for a given route, analyzing each leg for disruption exposure, weather risks, congestion, and geopolitical factors.',
  inputSchema: z.object({
    nodeIds: z.array(z.string()).min(2).describe('Ordered list of node IDs forming the route'),
    edgeIds: z.array(z.string()).min(1).describe('Ordered list of edge IDs forming the route'),
  }),
  execute: async (input) => {
    const legRisks = input.edgeIds.map(edgeId => {
      const edge = logisticsGraph.getEdge(edgeId);
      if (!edge) {
        return {
          edgeId,
          found: false,
          riskScore: 0.5,
          factors: ['edge_not_found'],
        };
      }

      const factors: string[] = [];
      if (edge.riskScore > 0.6) factors.push('high_base_risk');
      if (edge.congestionLevel > 0.7) factors.push('congestion');
      if (edge.activeDisruptions.length > 0) factors.push('active_disruption');
      if (edge.reliability < 0.7) factors.push('low_reliability');

      return {
        edgeId,
        found: true,
        fromNodeId: edge.fromNodeId,
        toNodeId: edge.toNodeId,
        mode: edge.mode,
        riskScore: edge.riskScore,
        congestionLevel: edge.congestionLevel,
        reliability: edge.reliability,
        activeDisruptions: edge.activeDisruptions,
        factors,
      };
    });

    const validLegs = legRisks.filter(l => l.found);
    const overallRisk = validLegs.length > 0
      ? Math.round(Math.max(...validLegs.map(l => l.riskScore)) * 100) / 100
      : 0.5;

    return {
      nodeCount: input.nodeIds.length,
      edgeCount: input.edgeIds.length,
      legRisks,
      overallRiskScore: overallRisk,
      highRiskLegs: legRisks.filter(l => l.riskScore > 0.6).length,
      disruptedLegs: legRisks.filter(l => l.found && 'activeDisruptions' in l && (l.activeDisruptions as string[]).length > 0).length,
      evaluatedAt: new Date().toISOString(),
    };
  },
});

export const estimateRouteCost = tool({
  description: 'Calculate a detailed cost breakdown for a route including transport, port handling, fuel, and risk premiums.',
  inputSchema: z.object({
    edgeIds: z.array(z.string()).min(1).describe('Ordered list of edge IDs forming the route'),
    cargoWeightTons: z.number().min(0).default(100).describe('Total cargo weight in metric tons'),
    cargoType: z.enum(['container', 'bulk', 'liquid', 'refrigerated', 'hazardous']).default('container').describe('Type of cargo being shipped'),
  }),
  execute: async (input) => {
    const cargoMultiplier: Record<string, number> = {
      container: 1.0,
      bulk: 0.8,
      liquid: 1.1,
      refrigerated: 1.4,
      hazardous: 1.8,
    };
    const multiplier = cargoMultiplier[input.cargoType] ?? 1.0;

    let totalTransportCost = 0;
    let totalPortHandling = 0;
    let totalFuelSurcharge = 0;

    const legCosts = input.edgeIds.map(edgeId => {
      const edge = logisticsGraph.getEdge(edgeId);
      if (!edge) {
        return { edgeId, found: false, totalCost: 0 };
      }

      const transportCost = edge.currentCostUsd * multiplier;
      const portHandling = edge.mode === 'maritime' ? 850 : edge.mode === 'air' ? 1200 : 350;
      const fuelSurcharge = transportCost * 0.15;

      totalTransportCost += transportCost;
      totalPortHandling += portHandling;
      totalFuelSurcharge += fuelSurcharge;

      return {
        edgeId,
        found: true,
        fromNodeId: edge.fromNodeId,
        toNodeId: edge.toNodeId,
        mode: edge.mode,
        transportCost: Math.round(transportCost * 100) / 100,
        portHandling: Math.round(portHandling * 100) / 100,
        fuelSurcharge: Math.round(fuelSurcharge * 100) / 100,
        totalLegCost: Math.round((transportCost + portHandling + fuelSurcharge) * 100) / 100,
      };
    });

    const insurancePremium = Math.round(totalTransportCost * 0.02 * 100) / 100;
    const totalCost = Math.round((totalTransportCost + totalPortHandling + totalFuelSurcharge + insurancePremium) * 100) / 100;

    return {
      legCosts,
      summary: {
        transportCost: Math.round(totalTransportCost * 100) / 100,
        portHandling: Math.round(totalPortHandling * 100) / 100,
        fuelSurcharge: Math.round(totalFuelSurcharge * 100) / 100,
        insurancePremium,
        totalCostUsd: totalCost,
      },
      cargoType: input.cargoType,
      cargoWeightTons: input.cargoWeightTons,
      currency: 'USD',
      estimatedAt: new Date().toISOString(),
    };
  },
});

export const simulateRouteWithDisruption = tool({
  description: 'Run a what-if simulation to see how a hypothetical disruption would affect a specific route, without modifying the actual graph.',
  inputSchema: z.object({
    edgeIds: z.array(z.string()).min(1).describe('Edge IDs of the route to simulate'),
    disruptedEdgeIds: z.array(z.string()).min(1).describe('Edge IDs to simulate as disrupted'),
    penaltyMultiplier: z.number().min(1).max(10).default(2).describe('Simulated penalty multiplier for disrupted edges'),
    disruptionDescription: z.string().describe('Description of the hypothetical disruption'),
  }),
  execute: async (input) => {
    const baseMetrics = { totalDuration: 0, totalCost: 0, maxRisk: 0 };
    const disruptedMetrics = { totalDuration: 0, totalCost: 0, maxRisk: 0 };

    const legImpacts = input.edgeIds.map(edgeId => {
      const edge = logisticsGraph.getEdge(edgeId);
      if (!edge) {
        return { edgeId, found: false, impacted: false };
      }

      const isDisrupted = input.disruptedEdgeIds.includes(edgeId);

      baseMetrics.totalDuration += edge.currentDurationHours;
      baseMetrics.totalCost += edge.currentCostUsd;
      baseMetrics.maxRisk = Math.max(baseMetrics.maxRisk, edge.riskScore);

      const simDuration = isDisrupted ? edge.currentDurationHours * input.penaltyMultiplier : edge.currentDurationHours;
      const simCost = isDisrupted ? edge.currentCostUsd * input.penaltyMultiplier : edge.currentCostUsd;
      const simRisk = isDisrupted ? Math.min(1, edge.riskScore + 0.3) : edge.riskScore;

      disruptedMetrics.totalDuration += simDuration;
      disruptedMetrics.totalCost += simCost;
      disruptedMetrics.maxRisk = Math.max(disruptedMetrics.maxRisk, simRisk);

      return {
        edgeId,
        found: true,
        impacted: isDisrupted,
        baseDuration: edge.currentDurationHours,
        simulatedDuration: simDuration,
        baseCost: edge.currentCostUsd,
        simulatedCost: simCost,
        baseRisk: edge.riskScore,
        simulatedRisk: simRisk,
      };
    });

    return {
      disruptionDescription: input.disruptionDescription,
      penaltyMultiplier: input.penaltyMultiplier,
      legsAnalyzed: legImpacts.length,
      legsImpacted: legImpacts.filter(l => l.impacted).length,
      legImpacts,
      comparison: {
        baseTotalDurationHours: Math.round(baseMetrics.totalDuration * 100) / 100,
        simulatedTotalDurationHours: Math.round(disruptedMetrics.totalDuration * 100) / 100,
        durationIncreasePercent: baseMetrics.totalDuration > 0
          ? Math.round(((disruptedMetrics.totalDuration - baseMetrics.totalDuration) / baseMetrics.totalDuration) * 10000) / 100
          : 0,
        baseTotalCostUsd: Math.round(baseMetrics.totalCost * 100) / 100,
        simulatedTotalCostUsd: Math.round(disruptedMetrics.totalCost * 100) / 100,
        costIncreasePercent: baseMetrics.totalCost > 0
          ? Math.round(((disruptedMetrics.totalCost - baseMetrics.totalCost) / baseMetrics.totalCost) * 10000) / 100
          : 0,
        baseMaxRisk: Math.round(baseMetrics.maxRisk * 100) / 100,
        simulatedMaxRisk: Math.round(disruptedMetrics.maxRisk * 100) / 100,
      },
      simulatedAt: new Date().toISOString(),
    };
  },
});

export const routingTools = {
  computeRoute,
  computeAlternativeRoutes,
  evaluateRouteRisk,
  estimateRouteCost,
  simulateRouteWithDisruption,
} as const;
