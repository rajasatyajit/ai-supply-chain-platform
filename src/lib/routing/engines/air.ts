/**
 * Air routing engine — great-circle arcs via spherical interpolation.
 * Produces smooth curved lines between airport pairs.
 */

type Coord = [number, number]; // [lng, lat]

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

/**
 * Generate intermediate points along the great-circle path between two points.
 * Uses spherical linear interpolation (SLERP).
 */
export function greatCircleArc(from: Coord, to: Coord, distanceKm?: number): Coord[] {
  const [lng1, lat1] = from;
  const [lng2, lat2] = to;

  // Compute distance if not provided (haversine)
  if (distanceKm === undefined) {
    const dLat = (lat2 - lat1) * DEG;
    const dLng = (lng2 - lng1) * DEG;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLng / 2) ** 2;
    distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  const numPoints = Math.max(10, Math.ceil(distanceKm / 200));

  // Convert to radians
  const phi1 = lat1 * DEG;
  const lam1 = lng1 * DEG;
  const phi2 = lat2 * DEG;
  const lam2 = lng2 * DEG;

  // Central angle
  const d = 2 * Math.asin(
    Math.sqrt(
      Math.sin((phi2 - phi1) / 2) ** 2 +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin((lam2 - lam1) / 2) ** 2
    )
  );

  if (d < 1e-10) return [from, to]; // same point

  const coords: Coord[] = [];
  for (let i = 0; i <= numPoints; i++) {
    const f = i / numPoints;
    const a = Math.sin((1 - f) * d) / Math.sin(d);
    const b = Math.sin(f * d) / Math.sin(d);

    const x = a * Math.cos(phi1) * Math.cos(lam1) + b * Math.cos(phi2) * Math.cos(lam2);
    const y = a * Math.cos(phi1) * Math.sin(lam1) + b * Math.cos(phi2) * Math.sin(lam2);
    const z = a * Math.sin(phi1) + b * Math.sin(phi2);

    const lat = Math.atan2(z, Math.sqrt(x * x + y * y)) * RAD;
    const lng = Math.atan2(y, x) * RAD;

    coords.push([lng, lat]);
  }

  return coords;
}
