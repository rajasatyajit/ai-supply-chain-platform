/**
 * Maritime routing engine.
 * Routes through a waypoint graph of major shipping lane chokepoints.
 * Includes land-crossing validator using simplified continent polygons.
 */

import { greatCircleArc } from './air';

type Coord = [number, number]; // [lng, lat]

// ── Maritime waypoint graph ──────────────────────────────────────────────────

interface Waypoint {
  id: string;
  coord: Coord;
  name: string;
}

const WAYPOINTS: Waypoint[] = [
  // Southeast Asia
  { id: 'malacca-w', coord: [98.5, 4.5], name: 'Malacca Strait West' },
  { id: 'malacca-e', coord: [101.0, 2.5], name: 'Malacca Strait East' },
  { id: 'singapore', coord: [103.8, 1.25], name: 'Singapore Strait' },

  // Indian Ocean
  { id: 'colombo', coord: [79.85, 6.93], name: 'Colombo' },
  { id: 'indian-ocean-s', coord: [75.0, -5.0], name: 'South Indian Ocean' },
  { id: 'indian-ocean-w', coord: [60.0, 5.0], name: 'West Indian Ocean' },

  // Middle East
  { id: 'hormuz', coord: [56.3, 26.5], name: 'Strait of Hormuz' },
  { id: 'bab-el-mandeb', coord: [43.3, 12.6], name: 'Bab el-Mandeb' },
  { id: 'aden', coord: [45.0, 12.8], name: 'Gulf of Aden' },

  // Suez
  { id: 'suez-s', coord: [32.58, 29.95], name: 'Suez South' },
  { id: 'suez-n', coord: [32.34, 31.26], name: 'Suez North' },

  // Mediterranean
  { id: 'med-e', coord: [30.0, 34.0], name: 'East Mediterranean' },
  { id: 'med-c', coord: [15.0, 36.0], name: 'Central Mediterranean' },
  { id: 'gibraltar', coord: [-5.6, 35.95], name: 'Strait of Gibraltar' },

  // Europe / North Atlantic
  { id: 'biscay', coord: [-5.0, 45.0], name: 'Bay of Biscay' },
  { id: 'english-channel', coord: [-2.0, 49.5], name: 'English Channel' },
  { id: 'dover', coord: [1.4, 51.0], name: 'Strait of Dover' },
  { id: 'north-sea', coord: [4.0, 54.0], name: 'North Sea' },
  { id: 'baltic-entry', coord: [11.0, 56.0], name: 'Baltic Entry (Skagerrak)' },

  // Africa
  { id: 'cape-good-hope', coord: [18.5, -34.35], name: 'Cape of Good Hope' },
  { id: 'mozambique-ch', coord: [40.0, -15.0], name: 'Mozambique Channel' },
  { id: 'west-africa', coord: [-5.0, 5.0], name: 'West Africa' },

  // Americas
  { id: 'panama-pac', coord: [-79.55, 9.08], name: 'Panama Pacific' },
  { id: 'panama-atl', coord: [-79.9, 9.35], name: 'Panama Atlantic' },
  { id: 'caribbean', coord: [-70.0, 18.0], name: 'Caribbean' },
  { id: 'us-east', coord: [-74.0, 40.0], name: 'US East Coast' },
  { id: 'us-gulf', coord: [-90.0, 28.0], name: 'US Gulf' },
  { id: 'us-west', coord: [-118.0, 33.5], name: 'US West Coast' },
  { id: 'cape-horn', coord: [-67.3, -55.98], name: 'Cape Horn' },
  { id: 'brazil-e', coord: [-35.0, -8.0], name: 'Brazil East Coast' },

  // Pacific
  { id: 'south-china-sea', coord: [115.0, 10.0], name: 'South China Sea' },
  { id: 'taiwan-strait', coord: [120.0, 24.0], name: 'Taiwan Strait' },
  { id: 'east-china-sea', coord: [125.0, 30.0], name: 'East China Sea' },
  { id: 'korea-strait', coord: [130.0, 34.0], name: 'Korea Strait' },
  { id: 'north-pacific', coord: [170.0, 35.0], name: 'North Pacific' },
  { id: 'south-pacific', coord: [-150.0, -15.0], name: 'South Pacific' },

  // Oceania
  { id: 'australia-ne', coord: [150.0, -20.0], name: 'NE Australia' },
  { id: 'australia-se', coord: [150.0, -35.0], name: 'SE Australia' },
];

// Adjacency: pairs of waypoint IDs that are connected by navigable sea lanes
const LANE_CONNECTIONS: [string, string][] = [
  // Southeast Asia chain
  ['malacca-w', 'malacca-e'], ['malacca-e', 'singapore'],
  ['singapore', 'south-china-sea'],

  // South China Sea → East Asia
  ['south-china-sea', 'taiwan-strait'], ['taiwan-strait', 'east-china-sea'],
  ['east-china-sea', 'korea-strait'], ['korea-strait', 'north-pacific'],

  // Singapore → Indian Ocean
  ['singapore', 'colombo'], ['singapore', 'indian-ocean-s'],
  ['colombo', 'indian-ocean-w'], ['indian-ocean-s', 'indian-ocean-w'],
  ['colombo', 'malacca-w'],

  // Indian Ocean → Middle East
  ['indian-ocean-w', 'aden'], ['aden', 'bab-el-mandeb'],
  ['indian-ocean-w', 'hormuz'],
  ['bab-el-mandeb', 'suez-s'], ['suez-s', 'suez-n'],

  // Suez → Mediterranean
  ['suez-n', 'med-e'], ['med-e', 'med-c'], ['med-c', 'gibraltar'],

  // Mediterranean → Atlantic Europe
  ['gibraltar', 'biscay'], ['biscay', 'english-channel'],
  ['english-channel', 'dover'], ['dover', 'north-sea'],
  ['north-sea', 'baltic-entry'],

  // Indian Ocean → Africa
  ['indian-ocean-w', 'mozambique-ch'], ['mozambique-ch', 'cape-good-hope'],
  ['indian-ocean-s', 'cape-good-hope'],
  ['indian-ocean-s', 'australia-ne'],

  // Africa → Atlantic
  ['cape-good-hope', 'west-africa'], ['west-africa', 'gibraltar'],
  ['cape-good-hope', 'brazil-e'],

  // Atlantic → Americas
  ['gibraltar', 'us-east'], ['west-africa', 'brazil-e'],
  ['us-east', 'caribbean'], ['caribbean', 'panama-atl'],
  ['us-east', 'dover'], ['us-east', 'english-channel'],
  ['us-gulf', 'caribbean'],

  // Panama
  ['panama-atl', 'panama-pac'],

  // Pacific Americas
  ['panama-pac', 'us-west'], ['panama-pac', 'south-pacific'],
  ['us-west', 'north-pacific'],
  ['cape-horn', 'panama-pac'], ['cape-horn', 'cape-good-hope'],
  ['cape-horn', 'brazil-e'],

  // Pacific → Asia
  ['north-pacific', 'east-china-sea'], ['north-pacific', 'us-west'],

  // Oceania
  ['australia-ne', 'south-china-sea'], ['australia-ne', 'australia-se'],
  ['australia-se', 'indian-ocean-s'],
];

// ── Build adjacency graph ────────────────────────────────────────────────────

interface WaypointEdge {
  to: string;
  distKm: number;
}

const waypointMap = new Map<string, Waypoint>();
const adjacency = new Map<string, WaypointEdge[]>();

function haversineKm(c1: Coord, c2: Coord): number {
  const R = 6371;
  const dLat = (c2[1] - c1[1]) * Math.PI / 180;
  const dLng = (c2[0] - c1[0]) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(c1[1] * Math.PI / 180) * Math.cos(c2[1] * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Initialize the graph
for (const wp of WAYPOINTS) {
  waypointMap.set(wp.id, wp);
  adjacency.set(wp.id, []);
}

for (const [a, b] of LANE_CONNECTIONS) {
  const wpA = waypointMap.get(a)!;
  const wpB = waypointMap.get(b)!;
  const dist = haversineKm(wpA.coord, wpB.coord);
  adjacency.get(a)!.push({ to: b, distKm: dist });
  adjacency.get(b)!.push({ to: a, distKm: dist });
}

// ── Dijkstra through waypoint graph ──────────────────────────────────────────

function findWaypointPath(startId: string, endId: string): string[] | null {
  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const visited = new Set<string>();

  dist.set(startId, 0);

  while (true) {
    // Find unvisited node with smallest distance
    let minDist = Infinity;
    let current = '';
    for (const [id, d] of Array.from(dist.entries())) {
      if (!visited.has(id) && d < minDist) {
        minDist = d;
        current = id;
      }
    }
    if (!current || current === endId) break;

    visited.add(current);

    for (const edge of adjacency.get(current) ?? []) {
      if (visited.has(edge.to)) continue;
      const newDist = minDist + edge.distKm;
      if (newDist < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, newDist);
        prev.set(edge.to, current);
      }
    }
  }

  if (!dist.has(endId)) return null;

  // Reconstruct path
  const path: string[] = [];
  let node: string | undefined = endId;
  while (node) {
    path.unshift(node);
    node = prev.get(node);
  }
  return path;
}

// ── Find nearest waypoint to a coordinate ────────────────────────────────────

function nearestWaypoint(coord: Coord): Waypoint {
  let best = WAYPOINTS[0];
  let bestDist = Infinity;
  for (const wp of WAYPOINTS) {
    const d = haversineKm(coord, wp.coord);
    if (d < bestDist) {
      bestDist = d;
      best = wp;
    }
  }
  return best;
}

// ── Land-crossing validation ─────────────────────────────────────────────────

// Simplified continent bounding polygons (convex hulls, not precise borders).
// Used to detect if a maritime segment obviously crosses land.
const LAND_EXCLUSION_ZONES: Coord[][] = [
  // Africa (simplified convex hull)
  [[-18, 35], [12, 37], [32, 30], [42, 12], [51, 12], [51, -1], [41, -17], [35, -35], [18, -35], [-18, 5], [-18, 35]],
  // South America
  [[-82, 12], [-35, 5], [-35, -8], [-40, -22], [-54, -35], [-68, -55], [-76, -45], [-82, -5], [-82, 12]],
  // Central America / Mexico (narrow land bridge)
  [[-117, 32], [-87, 15], [-82, 8], [-80, 8], [-77, 8], [-85, 10], [-97, 16], [-105, 20], [-117, 32]],
  // Malay Peninsula + Sumatra + Borneo (prevents cutting through)
  [[98, 8], [105, 6], [108, 2], [119, 5], [119, -1], [105, -6], [95, -6], [95, 0], [98, 8]],
];

function pointInPolygon(point: Coord, polygon: Coord[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0], yi = polygon[i][1];
    const xj = polygon[j][0], yj = polygon[j][1];

    const intersect = ((yi > point[1]) !== (yj > point[1])) &&
      (point[0] < (xj - xi) * (point[1] - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Check if a segment between two coords crosses a land exclusion zone. */
function segmentCrossesLand(a: Coord, b: Coord): boolean {
  // Check midpoint and quarter-points
  const checkPoints: Coord[] = [
    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    [(3 * a[0] + b[0]) / 4, (3 * a[1] + b[1]) / 4],
    [(a[0] + 3 * b[0]) / 4, (a[1] + 3 * b[1]) / 4],
  ];

  for (const pt of checkPoints) {
    for (const zone of LAND_EXCLUSION_ZONES) {
      if (pointInPolygon(pt, zone)) return true;
    }
  }
  return false;
}

/**
 * Validate that no segments in a maritime polyline cross land.
 * Returns true if valid (no land crossings).
 */
export function validateNoLandCrossing(polyline: Coord[]): boolean {
  for (let i = 0; i < polyline.length - 1; i++) {
    if (segmentCrossesLand(polyline[i], polyline[i + 1])) return false;
  }
  return true;
}

// ── Main maritime routing function ───────────────────────────────────────────

/**
 * Route a maritime edge through the chokepoint waypoint graph.
 * Returns a polyline of [lng, lat] coordinates following shipping lanes.
 */
export function maritimeRoute(from: Coord, to: Coord): Coord[] {
  const startWp = nearestWaypoint(from);
  const endWp = nearestWaypoint(to);

  // If same waypoint or very close (< 100km), just use great-circle
  if (startWp.id === endWp.id || haversineKm(from, to) < 100) {
    return greatCircleArc(from, to);
  }

  // Find path through waypoint graph
  const wpPath = findWaypointPath(startWp.id, endWp.id);
  if (!wpPath || wpPath.length === 0) {
    // No path found — fallback to great circle
    return greatCircleArc(from, to);
  }

  // Build full polyline: port → first waypoint → ... → last waypoint → port
  const allPoints: Coord[] = [from];
  let prev = from;

  for (const wpId of wpPath) {
    const wp = waypointMap.get(wpId)!;
    const segment = greatCircleArc(prev, wp.coord, haversineKm(prev, wp.coord));
    // Skip the first point (it's the same as prev)
    allPoints.push(...segment.slice(1));
    prev = wp.coord;
  }

  // Final segment: last waypoint → destination port
  const finalSegment = greatCircleArc(prev, to, haversineKm(prev, to));
  allPoints.push(...finalSegment.slice(1));

  return allPoints;
}
