import { z } from 'zod';
import { GeoLocation } from './disruption';

export const FacilityType = z.enum([
  'seaport',
  'airport',
  'rail_terminal',
  'distribution_center',
  'warehouse',
  'inland_port',
  'border_crossing',
]);

export type FacilityType = z.infer<typeof FacilityType>;

export const FacilityStatus = z.enum([
  'operational',
  'degraded',
  'congested',
  'closed',
  'unknown',
]);

export type FacilityStatus = z.infer<typeof FacilityStatus>;

export const Facility = z.object({
  id: z.string(),
  name: z.string(),
  type: FacilityType,
  location: GeoLocation,
  status: FacilityStatus,
  capacity: z.object({
    total: z.number(),
    utilized: z.number(),
    unit: z.string(),
  }),
  congestionLevel: z.number().min(0).max(1),
  averageProcessingTimeHours: z.number().min(0),
  operatingHours: z.string().optional(),
  connections: z.array(z.string()),
  metadata: z.record(z.string(), z.unknown()).default({}),
  lastUpdated: z.string().datetime(),
});

export type Facility = z.infer<typeof Facility>;

export const Port = Facility.extend({
  type: z.literal('seaport'),
  berthCount: z.number().int().min(0),
  maxVesselDraft: z.number().min(0).optional(),
  tidalRestrictions: z.boolean().default(false),
  pilotageRequired: z.boolean().default(true),
});

export type Port = z.infer<typeof Port>;

export const Airport = Facility.extend({
  type: z.literal('airport'),
  iataCode: z.string().length(3).optional(),
  icaoCode: z.string().length(4).optional(),
  cargoTerminals: z.number().int().min(0),
  maxCargoTonnage: z.number().min(0).optional(),
});

export type Airport = z.infer<typeof Airport>;
