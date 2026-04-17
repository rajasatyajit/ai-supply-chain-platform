import { z } from 'zod';

export const GeoLocation = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  name: z.string(),
  region: z.string(),
  country: z.string().optional(),
});

export type GeoLocation = z.infer<typeof GeoLocation>;

export const DisruptionType = z.enum([
  'weather',
  'geopolitical',
  'infrastructure',
  'labor',
  'congestion',
  'accident',
  'cyberattack',
  'pandemic',
  'regulatory',
]);

export type DisruptionType = z.infer<typeof DisruptionType>;

export const DisruptionSeverity = z.enum(['low', 'medium', 'high', 'critical']);

export type DisruptionSeverity = z.infer<typeof DisruptionSeverity>;

export const DisruptionSource = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string().url().optional(),
  credibilityScore: z.number().min(0).max(1),
  timestamp: z.string().datetime(),
});

export type DisruptionSource = z.infer<typeof DisruptionSource>;

export const Disruption = z.object({
  id: z.string().uuid(),
  type: DisruptionType,
  severity: DisruptionSeverity,
  title: z.string(),
  description: z.string(),
  location: GeoLocation,
  affectedNodeIds: z.array(z.string()),
  affectedEdgeIds: z.array(z.string()),
  estimatedDuration: z.object({
    minHours: z.number().min(0),
    maxHours: z.number().min(0),
    confidence: z.number().min(0).max(1),
  }),
  sources: z.array(DisruptionSource),
  confidence: z.number().min(0).max(1),
  detectedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  resolvedAt: z.string().datetime().optional(),
  tags: z.array(z.string()).default([]),
});

export type Disruption = z.infer<typeof Disruption>;

export const DisruptionDetectionOutput = z.object({
  disruptions: z.array(Disruption),
  summary: z.string(),
  totalDetected: z.number(),
  highSeverityCount: z.number(),
  analysisTimestamp: z.string().datetime(),
});

export type DisruptionDetectionOutput = z.infer<typeof DisruptionDetectionOutput>;
