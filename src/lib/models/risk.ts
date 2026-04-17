import { z } from 'zod';
import { GeoLocation, DisruptionType } from './disruption';

export const RiskCategory = z.enum([
  'supply_disruption',
  'demand_shock',
  'logistics_bottleneck',
  'regulatory_change',
  'geopolitical_instability',
  'natural_disaster',
  'cyber_threat',
  'labor_disruption',
  'price_volatility',
]);

export type RiskCategory = z.infer<typeof RiskCategory>;

export const RiskForecast = z.object({
  id: z.string().uuid(),
  category: RiskCategory,
  disruptionType: DisruptionType.optional(),
  title: z.string(),
  description: z.string(),
  location: GeoLocation,
  affectedNodeIds: z.array(z.string()),
  affectedEdgeIds: z.array(z.string()),
  probability: z.number().min(0).max(1),
  expectedImpactSeverity: z.enum(['low', 'medium', 'high', 'critical']),
  expectedStartDate: z.string().datetime(),
  expectedEndDate: z.string().datetime().optional(),
  expectedDurationHours: z.number().min(0),
  confidence: z.number().min(0).max(1),
  indicators: z.array(z.object({
    name: z.string(),
    value: z.number(),
    trend: z.enum(['increasing', 'stable', 'decreasing']),
    weight: z.number().min(0).max(1),
  })),
  mitigations: z.array(z.object({
    action: z.string(),
    effectiveness: z.number().min(0).max(1),
    costEstimateUsd: z.number().min(0).optional(),
  })),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
});

export type RiskForecast = z.infer<typeof RiskForecast>;

export const PredictionOutput = z.object({
  forecasts: z.array(RiskForecast),
  summary: z.string(),
  overallRiskLevel: z.enum(['low', 'elevated', 'high', 'critical']),
  timeHorizonDays: z.number(),
  modelConfidence: z.number().min(0).max(1),
  generatedAt: z.string().datetime(),
});

export type PredictionOutput = z.infer<typeof PredictionOutput>;
