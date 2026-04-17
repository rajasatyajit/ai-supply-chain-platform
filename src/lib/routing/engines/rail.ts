/**
 * Rail routing engine.
 * Phase 1 (pragmatic): uses OSRM road routing as a proxy since rail corridors
 * roughly parallel major road corridors in most countries.
 * Applies a slight lateral offset to visually distinguish rail from road on the map.
 */

import { roadRoute } from './road';
import { greatCircleArc } from './air';

type Coord = [number, number]; // [lng, lat]

const DEG = Math.PI / 180;

/**
 * Apply a small perpendicular offset to a polyline so rail routes
 * are visually distinguishable from road routes on the map.
 * Offset is ~500m to the right of the travel direction.
 */
function offsetPolyline(coords: Coord[], offsetKm: number = 0.5): Coord[] {
  if (coords.length < 2) return coords;

  const result: Coord[] = [];

  for (let i = 0; i < coords.length; i++) {
    // Compute bearing from previous to next point
    let bearing: number;
    if (i === 0) {
      bearing = computeBearing(coords[0], coords[1]);
    } else if (i === coords.length - 1) {
      bearing = computeBearing(coords[i - 1], coords[i]);
    } else {
      // Average bearing of incoming and outgoing segments
      const b1 = computeBearing(coords[i - 1], coords[i]);
      const b2 = computeBearing(coords[i], coords[i + 1]);
      bearing = averageBearing(b1, b2);
    }

    // Offset perpendicular (90 degrees to the right)
    const perpBearing = bearing + Math.PI / 2;
    const offsetDeg = offsetKm / 111.32; // rough km-to-degree at equator
    const latScale = Math.cos(coords[i][1] * DEG);

    result.push([
      coords[i][0] + offsetDeg * Math.sin(perpBearing) / Math.max(latScale, 0.1),
      coords[i][1] + offsetDeg * Math.cos(perpBearing),
    ]);
  }

  return result;
}

function computeBearing(from: Coord, to: Coord): number {
  const dLng = (to[0] - from[0]) * DEG;
  const lat1 = from[1] * DEG;
  const lat2 = to[1] * DEG;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return Math.atan2(y, x);
}

function averageBearing(b1: number, b2: number): number {
  const x = Math.cos(b1) + Math.cos(b2);
  const y = Math.sin(b1) + Math.sin(b2);
  return Math.atan2(y, x);
}

/**
 * Route a rail edge.
 * Uses OSRM road routing as a proxy (rail corridors parallel roads),
 * with a slight lateral offset for visual distinction.
 * Falls back to great-circle arc if OSRM fails.
 */
export async function railRoute(from: Coord, to: Coord): Promise<Coord[]> {
  try {
    const roadCoords = await roadRoute(from, to);

    // If OSRM returned a real route (not just the fallback straight line),
    // apply offset to distinguish from road visually
    if (roadCoords.length > 2) {
      return offsetPolyline(roadCoords);
    }

    // OSRM fallback was a straight line — use great-circle with offset instead
    return offsetPolyline(greatCircleArc(from, to));
  } catch {
    return offsetPolyline(greatCircleArc(from, to));
  }
}
