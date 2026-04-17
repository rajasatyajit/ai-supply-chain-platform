/**
 * Douglas-Peucker polyline simplification.
 * Reduces coordinate count while preserving shape.
 */

type Coord = [number, number]; // [lng, lat]

function perpendicularDistance(point: Coord, lineStart: Coord, lineEnd: Coord): number {
  const dx = lineEnd[0] - lineStart[0];
  const dy = lineEnd[1] - lineStart[1];

  if (dx === 0 && dy === 0) {
    // lineStart and lineEnd are the same point
    return Math.sqrt((point[0] - lineStart[0]) ** 2 + (point[1] - lineStart[1]) ** 2);
  }

  const t = ((point[0] - lineStart[0]) * dx + (point[1] - lineStart[1]) * dy) / (dx * dx + dy * dy);
  const nearestX = lineStart[0] + t * dx;
  const nearestY = lineStart[1] + t * dy;

  return Math.sqrt((point[0] - nearestX) ** 2 + (point[1] - nearestY) ** 2);
}

export function simplify(coords: Coord[], epsilon: number): Coord[] {
  if (coords.length <= 2) return coords;

  // Find the point with the maximum distance from the line between first and last
  let maxDist = 0;
  let maxIdx = 0;

  for (let i = 1; i < coords.length - 1; i++) {
    const d = perpendicularDistance(coords[i], coords[0], coords[coords.length - 1]);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplify(coords.slice(0, maxIdx + 1), epsilon);
    const right = simplify(coords.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  // All points within epsilon — keep only endpoints
  return [coords[0], coords[coords.length - 1]];
}

/** Pre-compute simplified versions for zoom-based serving. */
export function simplifyForZoomLevels(coords: Coord[]): {
  full: Coord[];
  z5: Coord[];
  z9: Coord[];
} {
  return {
    full: coords,
    z5: simplify(coords, 0.3),   // ~33km at equator — coarse for zoomed-out views
    z9: simplify(coords, 0.03),  // ~3.3km — medium detail
  };
}
