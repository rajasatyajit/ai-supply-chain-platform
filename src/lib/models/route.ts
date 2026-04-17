import { z } from 'zod';
import { TransportMode } from './vessel';

export const RouteLeg = z.object({
  id: z.string(),
  fromNodeId: z.string(),
  toNodeId: z.string(),
  edgeId: z.string(),
  mode: TransportMode,
  distanceKm: z.number().min(0),
  estimatedDurationHours: z.number().min(0),
  estimatedCostUsd: z.number().min(0),
  riskScore: z.number().min(0).max(1),
  congestionLevel: z.number().min(0).max(1),
  carrier: z.string().optional(),
});

export type RouteLeg = z.infer<typeof RouteLeg>;

export const Route = z.object({
  id: z.string().uuid(),
  name: z.string().optional(),
  origin: z.string(),
  destination: z.string(),
  legs: z.array(RouteLeg),
  totalDistanceKm: z.number().min(0),
  totalDurationHours: z.number().min(0),
  totalCostUsd: z.number().min(0),
  overallRiskScore: z.number().min(0).max(1),
  reliabilityScore: z.number().min(0).max(1),
  activeDisruptions: z.array(z.string()),
  computedAt: z.string().datetime(),
  validUntil: z.string().datetime(),
});

export type Route = z.infer<typeof Route>;

export const RouteConstraints = z.object({
  maxDurationHours: z.number().min(0).optional(),
  maxCostUsd: z.number().min(0).optional(),
  maxRiskScore: z.number().min(0).max(1).optional(),
  requiredWaypoints: z.array(z.string()).optional(),
  avoidNodes: z.array(z.string()).optional(),
  avoidEdges: z.array(z.string()).optional(),
  preferredModes: z.array(TransportMode).optional(),
  avoidModes: z.array(TransportMode).optional(),
});

export type RouteConstraints = z.infer<typeof RouteConstraints>;

export const RouteRequest = z.object({
  origin: z.string(),
  destination: z.string(),
  constraints: RouteConstraints.optional(),
  alternativeCount: z.number().int().min(1).max(10).default(3),
  optimizeFor: z.enum(['time', 'cost', 'risk', 'balanced']).default('balanced'),
});

export type RouteRequest = z.infer<typeof RouteRequest>;

export const RouteResponse = z.object({
  recommended: Route,
  alternatives: z.array(Route),
  computationTimeMs: z.number(),
  activeDisruptions: z.array(z.string()),
  warnings: z.array(z.string()),
});

export type RouteResponse = z.infer<typeof RouteResponse>;
