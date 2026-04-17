import { prisma } from '@/lib/db/client';
import { discoveryPrisma } from './discovery-db';
import type { GraphNode } from '@/lib/graph/types';
import { canonicalKey, isFuzzyDuplicate } from './dedup';
import {
  discoveryEntitiesTotal,
  discoveryDuplicatesRejected,
  discoveryRunDuration,
} from '@/lib/metrics/registry';

// Bounding boxes for major regions
const REGION_BBOXES: Record<string, { south: number; west: number; north: number; east: number }> = {
  'East Asia':        { south: 20, west: 100, north: 55, east: 145 },
  'Southeast Asia':   { south: -11, west: 95, north: 21, east: 140 },
  'South Asia':       { south: 5, west: 60, north: 38, east: 98 },
  'Middle East':      { south: 12, west: 32, north: 42, east: 63 },
  'Western Europe':   { south: 36, west: -10, north: 60, east: 15 },
  'Eastern Europe':   { south: 42, west: 15, north: 72, east: 60 },
  'North Africa':     { south: 15, west: -18, north: 38, east: 40 },
  'Sub-Saharan Africa':{ south: -35, west: -20, north: 15, east: 52 },
  'North America':    { south: 15, west: -170, north: 72, east: -50 },
  'South America':    { south: -56, west: -82, north: 13, east: -34 },
  'Oceania':          { south: -48, west: 110, north: -8, east: 180 },
  'Central Asia':     { south: 35, west: 50, north: 56, east: 88 },
};

interface DiscoveryInput {
  source: string;
  facilityType: string;
  region?: { name?: string; bbox?: { south: number; west: number; north: number; east: number } };
  limit: number;
}

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/reverse';
const OURAIRPORTS_CSV_URL = 'https://davidmegginson.github.io/ourairports-data/airports.csv';
const UA = 'SupplyChainIntelligence/1.0 (github.com/supply-chain-platform)';

// ─── Overpass queries by facility type ──────────────────────────────────────

function overpassQuery(type: string, bbox: { south: number; west: number; north: number; east: number }): string {
  const b = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  const timeout = 120;

  switch (type) {
    case 'seaport':
      return `[out:json][timeout:${timeout}];(
        node["seamark:type"="harbour"](${b});
        way["seamark:type"="harbour"](${b});
        node["harbour"="yes"](${b});
        way["landuse"="port"](${b});
        way["industrial"="port"](${b});
        relation["landuse"="port"](${b});
      );out center body qt;`;

    case 'airport':
      return `[out:json][timeout:${timeout}];(
        node["aeroway"="aerodrome"](${b});
        way["aeroway"="aerodrome"](${b});
        relation["aeroway"="aerodrome"](${b});
      );out center body qt;`;

    case 'rail_terminal':
      return `[out:json][timeout:${timeout}];(
        node["railway"="station"]["usage"~"freight|industrial|cargo"](${b});
        node["railway"="yard"](${b});
        way["railway"="yard"](${b});
        node["landuse"="railway"]["usage"~"freight|cargo"](${b});
      );out center body qt;`;

    case 'warehouse':
      return `[out:json][timeout:${timeout}];(
        way["building"="warehouse"](${b});
        node["building"="warehouse"](${b});
        way["industrial"="warehouse"](${b});
      );out center body qt 1000;`;  // limit warehouses — there are millions

    case 'factory':
      return `[out:json][timeout:${timeout}];(
        way["building"="industrial"]["name"](${b});
        way["industrial"="factory"]["name"](${b});
        way["man_made"="works"]["name"](${b});
      );out center body qt 500;`;

    case 'granary':
      return `[out:json][timeout:${timeout}];(
        node["man_made"="silo"](${b});
        way["man_made"="silo"](${b});
        node["building"="silo"](${b});
        way["building"="silo"](${b});
        way["industrial"="grain_elevator"](${b});
      );out center body qt 500;`;

    default:
      return `[out:json][timeout:${timeout}];node["amenity"](${b});out body qt 10;`;
  }
}

// ─── Parse Overpass response into GraphNodes ──────────────────────────────

function parseOverpassElements(
  elements: OverpassElement[],
  facilityType: GraphNode['type'],
  limit: number
): GraphNode[] {
  const nodes: GraphNode[] = [];
  const seen = new Set<string>();

  for (const el of elements) {
    if (nodes.length >= limit) break;

    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (!lat || !lng) continue;

    const name = el.tags?.name ?? el.tags?.['name:en'] ?? el.tags?.['seamark:name'] ?? el.tags?.ref ?? '';
    if (!name && facilityType !== 'warehouse' && facilityType !== 'granary') continue;

    const dedupKey = `${lat.toFixed(3)}_${lng.toFixed(3)}_${name}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const id = `${facilityType.slice(0, 4)}-osm-${el.id}`;
    const country = el.tags?.['addr:country'] ?? el.tags?.['is_in:country'] ?? '';

    nodes.push({
      id,
      type: facilityType,
      name: name || `${facilityType} at ${lat.toFixed(2)},${lng.toFixed(2)}`,
      lat,
      lng,
      region: regionFromCoords(lat, lng),
      country,
      status: 'operational',
      congestionLevel: 0,
      processingTimeHours: defaultProcessingTime(facilityType),
      capacity: 0,
      utilization: 0,
      metadata: {
        osmId: el.id,
        osmType: el.type,
        ...(el.tags?.iata ? { iata: el.tags.iata } : {}),
        ...(el.tags?.icao ? { icao: el.tags.icao } : {}),
      },
    });
  }

  return nodes;
}

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

// ─── OurAirports CSV parser ────────────────────────────────────────────────

let airportCsvCache: string | null = null;

async function fetchOurAirports(limit: number, countryFilter?: string): Promise<GraphNode[]> {
  if (!airportCsvCache) {
    const res = await fetch(OURAIRPORTS_CSV_URL, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`OurAirports fetch failed: ${res.status}`);
    airportCsvCache = await res.text();
  }

  const lines = airportCsvCache.split('\n');
  const header = lines[0].split(',').map(h => h.replace(/"/g, '').trim());

  const idxId = header.indexOf('id');
  const idxType = header.indexOf('type');
  const idxName = header.indexOf('name');
  const idxLat = header.indexOf('latitude_deg');
  const idxLng = header.indexOf('longitude_deg');
  const idxCountry = header.indexOf('iso_country');
  const idxRegion = header.indexOf('iso_region');
  const idxIata = header.indexOf('iata_code');
  const idxIcao = header.indexOf('ident');

  const nodes: GraphNode[] = [];

  for (let i = 1; i < lines.length && nodes.length < limit; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < header.length) continue;

    const type = cols[idxType];
    // Skip closed and heliports for supply chain relevance
    if (type === 'closed' || type === 'heliport') continue;

    const lat = parseFloat(cols[idxLat]);
    const lng = parseFloat(cols[idxLng]);
    if (isNaN(lat) || isNaN(lng)) continue;

    const country = cols[idxCountry] ?? '';
    if (countryFilter && country !== countryFilter) continue;

    const name = cols[idxName]?.replace(/"/g, '') ?? '';
    const iata = cols[idxIata]?.replace(/"/g, '') ?? '';
    const icao = cols[idxIcao]?.replace(/"/g, '') ?? '';
    const ourId = cols[idxId]?.replace(/"/g, '') ?? '';

    nodes.push({
      id: `air-oa-${ourId}`,
      type: 'airport',
      name: name || `Airport ${icao}`,
      lat,
      lng,
      region: regionFromCoords(lat, lng),
      country,
      status: 'operational',
      congestionLevel: 0,
      processingTimeHours: type === 'large_airport' ? 6 : type === 'medium_airport' ? 8 : 12,
      capacity: type === 'large_airport' ? 1000000 : type === 'medium_airport' ? 200000 : 50000,
      utilization: 0,
      metadata: {
        ourAirportsId: ourId,
        airportType: type,
        ...(iata ? { iata } : {}),
        ...(icao ? { icao } : {}),
      },
    });
  }

  return nodes;
}

// Simple CSV line parser that handles quoted fields
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

// ─── Reverse geocoding (batch, rate-limited) ──────────────────────────────

async function reverseGeocode(lat: number, lng: number): Promise<{ country: string; region: string }> {
  try {
    const res = await fetch(
      `${NOMINATIM_URL}?format=json&lat=${lat}&lon=${lng}&zoom=5&accept-language=en`,
      { headers: { 'User-Agent': UA } }
    );
    if (!res.ok) return { country: '', region: regionFromCoords(lat, lng) };
    const data = await res.json();
    return {
      country: data.address?.country ?? data.address?.country_code?.toUpperCase() ?? '',
      region: regionFromCoords(lat, lng),
    };
  } catch {
    return { country: '', region: regionFromCoords(lat, lng) };
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function regionFromCoords(lat: number, lng: number): string {
  for (const [name, bb] of Object.entries(REGION_BBOXES)) {
    if (lat >= bb.south && lat <= bb.north && lng >= bb.west && lng <= bb.east) {
      return name;
    }
  }
  if (lat > 60) return 'Arctic';
  if (lat < -60) return 'Antarctic';
  return 'Other';
}

function defaultProcessingTime(type: string): number {
  switch (type) {
    case 'seaport': return 24;
    case 'airport': return 6;
    case 'rail_terminal': return 8;
    case 'warehouse': return 6;
    case 'factory': return 48;
    case 'granary': return 24;
    case 'distribution_center': return 12;
    default: return 12;
  }
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ─── Main discovery runner ────────────────────────────────────────────────

export async function runDiscovery(runId: string, input: DiscoveryInput): Promise<void> {
  const facilityTypes = input.facilityType === 'all'
    ? ['seaport', 'airport', 'rail_terminal', 'warehouse', 'factory', 'granary']
    : [input.facilityType];

  const runStartTime = Date.now();
  let totalFound = 0;
  let totalCreated = 0;

  for (const type of facilityTypes) {
    let nodes: GraphNode[] = [];

    if ((input.source === 'ourairports' || input.source === 'all') && type === 'airport') {
      console.log(`[discovery:${runId}] Fetching airports from OurAirports...`);
      try {
        nodes = await fetchOurAirports(input.limit);
        console.log(`[discovery:${runId}] OurAirports returned ${nodes.length} airports`);
      } catch (err) {
        console.error(`[discovery:${runId}] OurAirports error:`, err);
      }
    }

    if (input.source === 'overpass' || input.source === 'all') {
      // Determine bboxes to query
      const bboxes: Array<{ name: string; bbox: typeof REGION_BBOXES[string] }> = [];

      if (input.region?.bbox) {
        bboxes.push({ name: input.region.name ?? 'custom', bbox: input.region.bbox });
      } else if (input.region?.name && REGION_BBOXES[input.region.name]) {
        bboxes.push({ name: input.region.name, bbox: REGION_BBOXES[input.region.name] });
      } else {
        // Query all regions
        for (const [name, bbox] of Object.entries(REGION_BBOXES)) {
          bboxes.push({ name, bbox });
        }
      }

      for (const { name, bbox } of bboxes) {
        if (nodes.length >= input.limit) break;
        console.log(`[discovery:${runId}] Querying Overpass for ${type} in ${name}...`);

        try {
          const query = overpassQuery(type, bbox);
          const res = await fetch(OVERPASS_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA },
            body: `data=${encodeURIComponent(query)}`,
          });

          if (!res.ok) {
            console.warn(`[discovery:${runId}] Overpass returned ${res.status} for ${type} in ${name}`);
            await sleep(5000); // back off on errors
            continue;
          }

          const data = await res.json();
          const parsed = parseOverpassElements(
            data.elements ?? [],
            type as GraphNode['type'],
            input.limit - nodes.length
          );
          nodes.push(...parsed);
          console.log(`[discovery:${runId}] ${name}: found ${parsed.length} ${type} facilities`);

          // Rate limit: wait between Overpass requests
          await sleep(2000);
        } catch (err) {
          console.error(`[discovery:${runId}] Overpass error for ${type} in ${name}:`, err);
          await sleep(5000);
        }
      }
    }

    totalFound += nodes.length;

    // Enrich a small sample of nodes missing country via Nominatim (rate limited)
    const needsCountry = nodes.filter(n => !n.country).slice(0, 10);
    if (needsCountry.length > 0) {
      console.log(`[discovery:${runId}] Enriching ${needsCountry.length} nodes via Nominatim...`);
      for (const node of needsCountry) {
        const geo = await reverseGeocode(node.lat, node.lng);
        node.country = geo.country;
        node.region = geo.region;
        await sleep(1100); // Nominatim: 1 req/sec
      }
    }

    // ── Dedup + Persist via isolated discovery DB ─────────────────────────
    console.log(`[discovery:${runId}] Dedup + persisting ${nodes.length} nodes...`);
    const dbSource = input.source === 'ourairports' ? 'ourairports' : 'overpass';
    let batchErrors = 0;
    let canonicalDupes = 0;
    let fuzzyDupes = 0;

    // Load existing nodes in this region+type for fuzzy dedup
    const region = nodes[0]?.region;
    const existingNodes: Array<{ name: string; lat: number; lng: number; type: string; canonicalHash: string | null }> = region
      ? await discoveryPrisma.facilityNode.findMany({
          where: { region, type },
          select: { name: true, lat: true, lng: true, type: true, canonicalHash: true },
        })
      : [];

    for (let i = 0; i < nodes.length; i += 50) {
      const batch = nodes.slice(i, i + 50);
      await Promise.all(batch.map(async (node) => {
        try {
          // 1. Canonical key check
          const hash = canonicalKey(node.name, node.lat, node.lng, node.type);
          const existsByHash = existingNodes.some(e => e.canonicalHash === hash);
          if (!existsByHash) {
            const dbHit = await discoveryPrisma.facilityNode.findFirst({
              where: { canonicalHash: hash },
              select: { id: true },
            });
            if (dbHit) { canonicalDupes++; return; }
          } else {
            canonicalDupes++;
            return;
          }

          // 2. Fuzzy dedup check
          const candidate = { name: node.name, lat: node.lat, lng: node.lng, type: node.type };
          const fuzzyMatch = existingNodes.some(e => isFuzzyDuplicate(candidate, e));
          if (fuzzyMatch) { fuzzyDupes++; return; }

          // 3. Persist via isolated DB
          const sourceId = `osm-${(node.metadata as Record<string, unknown>).osmId ?? node.id}`;
          await discoveryPrisma.facilityNode.upsert({
            where: { source_sourceId: { source: dbSource, sourceId } },
            create: {
              id: node.id,
              type: node.type,
              name: node.name,
              lat: node.lat,
              lng: node.lng,
              region: node.region,
              country: node.country,
              status: node.status,
              congestionLevel: node.congestionLevel,
              processingTimeHours: node.processingTimeHours,
              capacity: node.capacity,
              utilization: node.utilization,
              metadata: node.metadata as object,
              source: dbSource,
              sourceId,
              canonicalHash: hash,
              confidence: 0.6,
            },
            update: {
              lat: node.lat,
              lng: node.lng,
              metadata: node.metadata as object,
              lastVerified: new Date(),
            },
          });
          totalCreated++;
          // Add to local cache for subsequent fuzzy checks within this batch
          existingNodes.push({ name: node.name, lat: node.lat, lng: node.lng, type: node.type, canonicalHash: hash });
        } catch (err) {
          batchErrors++;
          if (batchErrors <= 3) {
            console.error(`[discovery:${runId}] upsert failed for ${node.id}:`, err instanceof Error ? err.message : err);
          }
        }
      }));
    }
    if (canonicalDupes > 0 || fuzzyDupes > 0) {
      discoveryDuplicatesRejected.inc({ reason: 'canonical' }, canonicalDupes);
      discoveryDuplicatesRejected.inc({ reason: 'fuzzy' }, fuzzyDupes);
      console.log(`[discovery:${runId}] Rejected: ${canonicalDupes} canonical dupes, ${fuzzyDupes} fuzzy dupes`);
    }
    discoveryEntitiesTotal.inc({ class: type, source: dbSource, region: region ?? 'unknown' }, totalCreated);
    if (batchErrors > 0) {
      console.warn(`[discovery:${runId}] ${batchErrors} nodes failed to persist`);
    }
    console.log(`[discovery:${runId}] Persisted ${totalCreated} nodes so far`);

    // Update run progress (use serving prisma for DiscoveryRun — it's a control table)
    await prisma.discoveryRun.update({
      where: { id: runId },
      data: { nodesFound: totalFound, nodesCreated: totalCreated },
    });
  }

  // Mark complete
  const elapsed = (Date.now() - runStartTime) / 1000;
  discoveryRunDuration.observe(elapsed);

  await prisma.discoveryRun.update({
    where: { id: runId },
    data: {
      status: 'completed',
      nodesFound: totalFound,
      nodesCreated: totalCreated,
      completedAt: new Date(),
    },
  });

  console.log(`[discovery:${runId}] Complete: ${totalFound} found, ${totalCreated} created`);
}
