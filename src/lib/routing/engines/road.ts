/**
 * Road routing engine — OSRM public demo server.
 * Self-throttled to 1 req/sec with retry on 429.
 */

type Coord = [number, number]; // [lng, lat]

const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving';
const UA = 'HaloTracer/1.0 (supply-chain-intelligence)';
const MIN_REQUEST_INTERVAL_MS = 1100; // 1 req/sec courtesy limit
const MAX_RETRIES = 3;

let lastRequestTime = 0;

async function throttle(): Promise<void> {
  const now = Date.now();
  const wait = MIN_REQUEST_INTERVAL_MS - (now - lastRequestTime);
  if (wait > 0) {
    await new Promise(r => setTimeout(r, wait));
  }
  lastRequestTime = Date.now();
}

/**
 * Fetch a road route polyline from OSRM.
 * Returns GeoJSON-ordered coordinates [lng, lat][].
 * Falls back to straight line on failure.
 */
export async function roadRoute(from: Coord, to: Coord): Promise<Coord[]> {
  const url = `${OSRM_BASE}/${from[0]},${from[1]};${to[0]},${to[1]}?overview=full&geometries=geojson`;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    await throttle();

    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(15000),
      });

      if (res.status === 429) {
        // Rate limited — exponential backoff
        const backoff = 2000 * (2 ** attempt);
        console.warn(`[road-router] 429 rate limited, backing off ${backoff}ms`);
        await new Promise(r => setTimeout(r, backoff));
        continue;
      }

      if (!res.ok) {
        console.warn(`[road-router] OSRM returned ${res.status}`);
        break;
      }

      const data = await res.json();
      const coords = data?.routes?.[0]?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        return coords as Coord[];
      }
    } catch (err) {
      console.warn(`[road-router] OSRM request failed (attempt ${attempt + 1}):`, err instanceof Error ? err.message : err);
    }
  }

  // Fallback: straight line
  return [from, to];
}
