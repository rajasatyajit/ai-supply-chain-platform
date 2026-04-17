import { z } from 'zod';
import { GeoLocation } from './disruption';

export const TransportMode = z.enum([
  'maritime',
  'air',
  'rail',
  'road',
  'pipeline',
  'multimodal',
]);

export type TransportMode = z.infer<typeof TransportMode>;

export const VesselStatus = z.enum([
  'underway',
  'anchored',
  'moored',
  'at_berth',
  'loading',
  'unloading',
  'in_transit',
  'delayed',
  'unknown',
]);

export type VesselStatus = z.infer<typeof VesselStatus>;

export const Vessel = z.object({
  id: z.string(),
  name: z.string(),
  imo: z.string().optional(),
  mmsi: z.string().optional(),
  type: z.enum(['container', 'bulk', 'tanker', 'roro', 'general_cargo', 'aircraft', 'train', 'truck']),
  mode: TransportMode,
  status: VesselStatus,
  currentPosition: GeoLocation.optional(),
  heading: z.number().min(0).max(360).optional(),
  speed: z.number().min(0).optional(),
  origin: z.string().optional(),
  destination: z.string().optional(),
  eta: z.string().datetime().optional(),
  cargoCapacity: z.number().min(0).optional(),
  cargoUtilization: z.number().min(0).max(1).optional(),
  lastUpdated: z.string().datetime(),
});

export type Vessel = z.infer<typeof Vessel>;

export const Shipment = z.object({
  id: z.string().uuid(),
  vesselId: z.string(),
  origin: z.string(),
  destination: z.string(),
  departureTime: z.string().datetime(),
  estimatedArrival: z.string().datetime(),
  actualArrival: z.string().datetime().optional(),
  cargoType: z.string(),
  weight: z.number().min(0),
  weightUnit: z.enum(['kg', 'ton', 'lb']),
  status: z.enum(['scheduled', 'in_transit', 'delayed', 'delivered', 'cancelled']),
  routeId: z.string().optional(),
});

export type Shipment = z.infer<typeof Shipment>;
