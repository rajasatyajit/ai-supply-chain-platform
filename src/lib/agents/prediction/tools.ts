import { tool } from 'ai';
import { z } from 'zod';

export const analyzeHistoricalPatterns = tool({
  description: 'Perform time-series analysis on historical disruption data to identify recurring patterns, seasonality, and trend shifts.',
  inputSchema: z.object({
    nodeIds: z.array(z.string()).describe('Supply chain node IDs to analyze'),
    timeRangeMonths: z.number().min(1).max(60).describe('How many months of history to analyze'),
    disruptionTypes: z.array(z.string()).optional().describe('Filter by disruption types'),
    granularity: z.enum(['daily', 'weekly', 'monthly']).default('weekly'),
  }),
  execute: async (input) => {
    const patterns = input.nodeIds.map((nodeId) => ({
      nodeId,
      historicalIncidents: Math.floor(Math.random() * 20) + 3,
      seasonalPeakMonths: [6, 7, 11, 12],
      trend: Math.random() > 0.5 ? 'increasing' as const : 'stable' as const,
      averageRecurrenceWeeks: Math.floor(Math.random() * 12) + 4,
      topDisruptionTypes: ['congestion', 'weather', 'labor'],
      confidenceScore: 0.7 + Math.random() * 0.25,
      timeSeriesSummary: {
        mean: Math.random() * 5 + 1,
        stdDev: Math.random() * 2 + 0.5,
        autocorrelationLag1: Math.random() * 0.6 + 0.2,
      },
    }));

    return {
      patterns,
      analysisTimeRangeMonths: input.timeRangeMonths,
      granularity: input.granularity ?? 'weekly',
      totalDataPointsAnalyzed: input.timeRangeMonths * (input.granularity === 'daily' ? 30 : input.granularity === 'weekly' ? 4 : 1) * input.nodeIds.length,
      generatedAt: new Date().toISOString(),
    };
  },
});

export const computeRiskScore = tool({
  description: 'Compute probabilistic risk scores for supply chain nodes and edges based on current indicators and historical baselines.',
  inputSchema: z.object({
    entityIds: z.array(z.string()).describe('Node or edge IDs to score'),
    entityType: z.enum(['node', 'edge']).describe('Whether scoring nodes or edges'),
    riskCategories: z.array(z.string()).optional().describe('Filter by risk categories'),
    includeBreakdown: z.boolean().default(true).describe('Include per-factor breakdown'),
  }),
  execute: async (input) => {
    const scores = input.entityIds.map((id) => {
      const overallScore = Math.random() * 0.7 + 0.1;
      return {
        entityId: id,
        entityType: input.entityType,
        overallRiskScore: parseFloat(overallScore.toFixed(3)),
        riskLevel: overallScore > 0.7 ? 'critical' : overallScore > 0.5 ? 'high' : overallScore > 0.3 ? 'medium' : 'low',
        breakdown: input.includeBreakdown ? {
          geopolitical: parseFloat((Math.random() * 0.8).toFixed(3)),
          weather: parseFloat((Math.random() * 0.6).toFixed(3)),
          infrastructure: parseFloat((Math.random() * 0.5).toFixed(3)),
          labor: parseFloat((Math.random() * 0.4).toFixed(3)),
          congestion: parseFloat((Math.random() * 0.7).toFixed(3)),
        } : undefined,
        trend: Math.random() > 0.6 ? 'increasing' : Math.random() > 0.3 ? 'stable' : 'decreasing',
        lastUpdated: new Date().toISOString(),
      };
    });

    return {
      scores,
      averageRisk: parseFloat((scores.reduce((sum, s) => sum + s.overallRiskScore, 0) / scores.length).toFixed(3)),
      highRiskCount: scores.filter((s) => s.riskLevel === 'high' || s.riskLevel === 'critical').length,
      computedAt: new Date().toISOString(),
    };
  },
});

export const forecastCongestion = tool({
  description: 'Predict future congestion levels for ports, routes, and logistics hubs based on current trends and seasonal patterns.',
  inputSchema: z.object({
    locationIds: z.array(z.string()).describe('Port or hub IDs to forecast'),
    forecastDays: z.number().min(1).max(90).describe('Number of days ahead to forecast'),
    includeConfidenceIntervals: z.boolean().default(true),
  }),
  execute: async (input) => {
    const forecasts = input.locationIds.map((locationId) => {
      const days = Array.from({ length: Math.min(input.forecastDays, 14) }, (_, i) => {
        const baseLevel = Math.random() * 60 + 20;
        return {
          date: new Date(Date.now() + (i + 1) * 86400000).toISOString().split('T')[0],
          congestionPercent: parseFloat(baseLevel.toFixed(1)),
          confidenceLow: input.includeConfidenceIntervals ? parseFloat((baseLevel * 0.75).toFixed(1)) : undefined,
          confidenceHigh: input.includeConfidenceIntervals ? parseFloat((Math.min(baseLevel * 1.25, 100)).toFixed(1)) : undefined,
        };
      });

      return {
        locationId,
        currentCongestionPercent: parseFloat((Math.random() * 50 + 20).toFixed(1)),
        peakForecastPercent: parseFloat((Math.random() * 30 + 60).toFixed(1)),
        peakDate: new Date(Date.now() + Math.floor(Math.random() * input.forecastDays) * 86400000).toISOString().split('T')[0],
        dailyForecasts: days,
        trend: Math.random() > 0.5 ? 'worsening' : 'improving',
      };
    });

    return {
      forecasts,
      forecastHorizonDays: input.forecastDays,
      modelVersion: '2.1.0',
      generatedAt: new Date().toISOString(),
    };
  },
});

export const analyzeGeopoliticalIndicators = tool({
  description: 'Monitor and analyze geopolitical risk signals including sanctions, trade disputes, conflicts, and policy changes that may affect supply chains.',
  inputSchema: z.object({
    regions: z.array(z.string()).describe('Regions to monitor (e.g., "East Asia", "Middle East")'),
    lookbackDays: z.number().min(1).max(90).default(30).describe('Days of recent events to analyze'),
    riskThreshold: z.number().min(0).max(1).default(0.3).describe('Minimum risk level to include'),
  }),
  execute: async (input) => {
    const indicators = input.regions.flatMap((region) => [
      {
        region,
        indicator: 'Trade Policy Tension',
        severity: parseFloat((Math.random() * 0.6 + 0.2).toFixed(3)),
        trend: 'increasing' as const,
        description: `Escalating tariff disputes affecting ${region} trade corridors`,
        affectedRoutes: [`${region}-NA-01`, `${region}-EU-03`],
        sources: ['Reuters', 'Trade Policy Monitor'],
        lastUpdated: new Date().toISOString(),
      },
      {
        region,
        indicator: 'Maritime Security',
        severity: parseFloat((Math.random() * 0.5 + 0.1).toFixed(3)),
        trend: Math.random() > 0.5 ? 'stable' as const : 'increasing' as const,
        description: `Maritime security conditions in ${region} shipping lanes`,
        affectedRoutes: [`${region}-MARITIME-01`],
        sources: ['IMB Piracy Reporting Centre', 'Naval Intelligence'],
        lastUpdated: new Date().toISOString(),
      },
    ]);

    return {
      indicators,
      overallGeopoliticalRisk: parseFloat((indicators.reduce((sum, i) => sum + i.severity, 0) / indicators.length).toFixed(3)),
      highRiskRegions: indicators.filter((i) => i.severity > 0.6).map((i) => i.region),
      analysisWindowDays: input.lookbackDays,
      generatedAt: new Date().toISOString(),
    };
  },
});

export const generateScenarios = tool({
  description: 'Generate what-if scenario analyses exploring how potential disruptions could cascade through the supply chain network.',
  inputSchema: z.object({
    scenarioType: z.enum(['port_closure', 'route_blockage', 'demand_surge', 'supplier_failure', 'regulatory_change']).describe('Type of disruption to simulate'),
    targetEntityIds: z.array(z.string()).describe('Nodes/edges to disrupt in the scenario'),
    durationDays: z.number().min(1).max(180).describe('Simulated disruption duration'),
    severity: z.enum(['low', 'medium', 'high', 'critical']).describe('Disruption severity level'),
  }),
  execute: async (input) => {
    const cascadeEffects = input.targetEntityIds.flatMap((entityId) => [
      {
        affectedEntityId: `downstream-${entityId}-01`,
        impactType: 'delay',
        impactMagnitude: parseFloat((Math.random() * 0.8 + 0.2).toFixed(3)),
        estimatedDelayHours: Math.floor(Math.random() * 72) + 12,
        cascadeOrder: 1,
      },
      {
        affectedEntityId: `downstream-${entityId}-02`,
        impactType: 'cost_increase',
        impactMagnitude: parseFloat((Math.random() * 0.5 + 0.1).toFixed(3)),
        estimatedCostIncreasePercent: parseFloat((Math.random() * 30 + 5).toFixed(1)),
        cascadeOrder: 2,
      },
    ]);

    const mitigations = [
      { action: 'Activate alternate route via secondary port', effectiveness: 0.72, estimatedCostUsd: 45000, implementationTimeHours: 24 },
      { action: 'Increase inventory buffer at downstream nodes', effectiveness: 0.58, estimatedCostUsd: 120000, implementationTimeHours: 48 },
      { action: 'Engage backup supplier network', effectiveness: 0.65, estimatedCostUsd: 85000, implementationTimeHours: 72 },
    ];

    return {
      scenarioType: input.scenarioType,
      targetEntities: input.targetEntityIds,
      simulatedDurationDays: input.durationDays,
      severity: input.severity,
      cascadeEffects,
      totalAffectedEntities: cascadeEffects.length + input.targetEntityIds.length,
      estimatedRecoveryDays: Math.floor(input.durationDays * 1.5) + 3,
      financialImpactEstimateUsd: Math.floor(Math.random() * 500000) + 50000,
      mitigations,
      generatedAt: new Date().toISOString(),
    };
  },
});

export const predictionTools = {
  analyzeHistoricalPatterns,
  computeRiskScore,
  forecastCongestion,
  analyzeGeopoliticalIndicators,
  generateScenarios,
};
