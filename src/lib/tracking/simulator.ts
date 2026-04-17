/**
 * Vessel position simulator.
 * Generates synthetic vessel positions along maritime routes between ports.
 * Each vessel moves along a pre-computed polyline at a realistic speed.
 */

import { logisticsGraph } from '@/lib/graph/graph';
import { maritimeRoute } from '@/lib/routing/engines/maritime';

type Coord = [number, number]; // [lng, lat]

export interface VesselPosition {
  mmsi: string;       // Maritime Mobile Service Identity (simulated)
  name: string;
  lat: number;
  lng: number;
  sog: number;        // Speed over ground (knots)
  cog: number;        // Course over ground (degrees)
  heading: number;
  vesselType: string;  // container, bulk, tanker
  fromPort: string;
  toPort: string;
  progress: number;   // 0-1 along route
  timestamp: number;
}

interface SimulatedVessel {
  mmsi: string;
  name: string;
  vesselType: string;
  fromPortId: string;
  toPortId: string;
  route: Coord[];       // polyline
  routeLengths: number[]; // cumulative distance at each point
  totalDistance: number;
  speedKnots: number;
  progress: number;     // 0-1
  startTime: number;
}

const DEG = Math.PI / 180;

function haversineKm(c1: Coord, c2: Coord): number {
  const dLat = (c2[1] - c1[1]) * DEG;
  const dLng = (c2[0] - c1[0]) * DEG;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(c1[1] * DEG) * Math.cos(c2[1] * DEG) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function bearing(from: Coord, to: Coord): number {
  const dLng = (to[0] - from[0]) * DEG;
  const lat1 = from[1] * DEG;
  const lat2 = to[1] * DEG;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
}

/** Interpolate position along a polyline given progress 0-1. */
function interpolatePosition(route: Coord[], lengths: number[], totalDist: number, progress: number): Coord {
  const targetDist = progress * totalDist;
  // Find the segment
  for (let i = 1; i < route.length; i++) {
    if (lengths[i] >= targetDist) {
      const segStart = lengths[i - 1];
      const segEnd = lengths[i];
      const segProgress = segEnd > segStart ? (targetDist - segStart) / (segEnd - segStart) : 0;
      const lng = route[i - 1][0] + segProgress * (route[i][0] - route[i - 1][0]);
      const lat = route[i - 1][1] + segProgress * (route[i][1] - route[i - 1][1]);
      return [lng, lat];
    }
  }
  return route[route.length - 1];
}

// Vessel name parts for generation
const PREFIXES = ['MSC', 'CMA CGM', 'COSCO', 'Evergreen', 'Hapag-Lloyd', 'ONE', 'Maersk', 'Yang Ming', 'ZIM', 'HMM'];
const SUFFIXES = ['Fortune', 'Liberty', 'Star', 'Express', 'Bridge', 'Glory', 'Harmony', 'Pioneer', 'Navigator', 'Horizon'];

const VESSEL_TYPES = ['container', 'container', 'container', 'bulk', 'bulk', 'tanker'];

let vessels: SimulatedVessel[] = [];
let initialized = false;

/** Initialize simulated vessels from maritime edges in the graph. */
function initializeVessels(): void {
  if (initialized) return;
  initialized = true;

  const allEdges = logisticsGraph.getAllEdges();
  const maritimeEdges = allEdges.filter(e => e.mode === 'maritime');

  // Pick up to 30 maritime routes to simulate vessels on
  const selectedEdges = maritimeEdges
    .sort(() => Math.random() - 0.5)
    .slice(0, 30);

  for (let i = 0; i < selectedEdges.length; i++) {
    const edge = selectedEdges[i];
    const fromNode = logisticsGraph.getNode(edge.fromNodeId);
    const toNode = logisticsGraph.getNode(edge.toNodeId);
    if (!fromNode || !toNode) continue;

    const from: Coord = [fromNode.lng, fromNode.lat];
    const to: Coord = [toNode.lng, toNode.lat];

    const route = maritimeRoute(from, to);
    if (route.length < 2) continue;

    // Compute cumulative distances
    const lengths = [0];
    for (let j = 1; j < route.length; j++) {
      lengths.push(lengths[j - 1] + haversineKm(route[j - 1], route[j]));
    }
    const totalDistance = lengths[lengths.length - 1];
    if (totalDistance < 50) continue; // Skip very short routes

    const mmsi = `${200000000 + i * 1000 + Math.floor(Math.random() * 999)}`;
    const prefix = PREFIXES[i % PREFIXES.length];
    const suffix = SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)];
    const vesselType = VESSEL_TYPES[Math.floor(Math.random() * VESSEL_TYPES.length)];

    // Speed: container 14-22 knots, bulk 10-15, tanker 12-16
    let speedKnots: number;
    switch (vesselType) {
      case 'container': speedKnots = 14 + Math.random() * 8; break;
      case 'bulk': speedKnots = 10 + Math.random() * 5; break;
      default: speedKnots = 12 + Math.random() * 4;
    }

    vessels.push({
      mmsi,
      name: `${prefix} ${suffix}`,
      vesselType,
      fromPortId: edge.fromNodeId,
      toPortId: edge.toNodeId,
      route,
      routeLengths: lengths,
      totalDistance,
      speedKnots,
      progress: Math.random(), // Start at random position along route
      startTime: Date.now(),
    });
  }

  console.log(`[tracking] Initialized ${vessels.length} simulated vessels`);
}

/** Advance all vessels and return current positions. */
export function getVesselPositions(): VesselPosition[] {
  initializeVessels();

  const now = Date.now();
  const positions: VesselPosition[] = [];

  for (const vessel of vessels) {
    // Advance progress based on speed and time
    // 1 knot = 1.852 km/h
    const elapsedHours = (now - vessel.startTime) / 3600000;
    const distanceTraveled = vessel.speedKnots * 1.852 * elapsedHours;
    vessel.progress = (distanceTraveled / vessel.totalDistance) % 1;
    if (vessel.progress < 0) vessel.progress += 1;

    const pos = interpolatePosition(vessel.route, vessel.routeLengths, vessel.totalDistance, vessel.progress);

    // Compute bearing from current to next point
    const nextProgress = Math.min(vessel.progress + 0.001, 1);
    const nextPos = interpolatePosition(vessel.route, vessel.routeLengths, vessel.totalDistance, nextProgress);
    const cog = bearing(pos, nextPos);

    positions.push({
      mmsi: vessel.mmsi,
      name: vessel.name,
      lat: pos[1],
      lng: pos[0],
      sog: vessel.speedKnots + (Math.random() - 0.5) * 2, // slight variation
      cog,
      heading: cog,
      vesselType: vessel.vesselType,
      fromPort: vessel.fromPortId,
      toPort: vessel.toPortId,
      progress: vessel.progress,
      timestamp: now,
    });
  }

  return positions;
}

/** Get positions filtered to a bounding box. */
export function getVesselPositionsInBBox(
  south: number, west: number, north: number, east: number,
): VesselPosition[] {
  return getVesselPositions().filter(p =>
    p.lat >= south && p.lat <= north && p.lng >= west && p.lng <= east
  );
}

/** Reset simulator (for testing). */
export function resetSimulator(): void {
  vessels = [];
  initialized = false;
}
