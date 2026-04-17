import { tool } from 'ai';
import { z } from 'zod';

const OSM_HEADERS = {
  'User-Agent': 'SupplyChainIntelligence/1.0',
  'Content-Type': 'application/x-www-form-urlencoded',
};

const NOMINATIM_HEADERS = {
  'User-Agent': 'SupplyChainIntelligence/1.0',
  Accept: 'application/json',
};

// --- Types ---

interface NormalizedFacility {
  id: string;
  name: string;
  lat: number;
  lng: number;
  country: string;
  type: string;
  source: string;
  tags?: Record<string, string>;
}

// --- In-memory cache for OurAirports CSV ---

let airportsCsvCache: string | null = null;
let airportsCsvTimestamp = 0;
const AIRPORTS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

// --- Helpers ---

function buildOverpassQuery(
  facilityType: string,
  bbox: { south: number; west: number; north: number; east: number },
  limit: number
): string {
  const bboxStr = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;

  const tagFilters: Record<string, string[]> = {
    seaport: [
      `node["amenity"="port"](${bboxStr})`,
      `way["amenity"="port"](${bboxStr})`,
      `node["industrial"="port"](${bboxStr})`,
      `way["industrial"="port"](${bboxStr})`,
      `way["landuse"="port"](${bboxStr})`,
      `node["man_made"="pier"]["usage"="commercial"](${bboxStr})`,
      `way["man_made"="pier"]["usage"="commercial"](${bboxStr})`,
      `node["harbour"="yes"](${bboxStr})`,
      `way["harbour"="yes"](${bboxStr})`,
    ],
    airport: [
      `node["aeroway"="aerodrome"](${bboxStr})`,
      `way["aeroway"="aerodrome"](${bboxStr})`,
    ],
    rail_terminal: [
      `node["railway"="station"]["usage"="freight"](${bboxStr})`,
      `node["railway"="station"]["usage"="industrial"](${bboxStr})`,
      `way["railway"="station"]["usage"="freight"](${bboxStr})`,
      `way["railway"="station"]["usage"="industrial"](${bboxStr})`,
      `node["railway"="yard"](${bboxStr})`,
      `way["railway"="yard"](${bboxStr})`,
    ],
    warehouse: [
      `node["building"="warehouse"](${bboxStr})`,
      `way["building"="warehouse"](${bboxStr})`,
      `node["industrial"="warehouse"](${bboxStr})`,
      `way["industrial"="warehouse"](${bboxStr})`,
    ],
    granary: [
      `node["man_made"="silo"](${bboxStr})`,
      `way["man_made"="silo"](${bboxStr})`,
      `node["building"="silo"](${bboxStr})`,
      `way["building"="silo"](${bboxStr})`,
      `node["landuse"="farmyard"]["crop_storage"="yes"](${bboxStr})`,
      `way["landuse"="farmyard"]["crop_storage"="yes"](${bboxStr})`,
    ],
    factory: [
      `node["industrial"="factory"](${bboxStr})`,
      `way["industrial"="factory"](${bboxStr})`,
      `node["man_made"="works"](${bboxStr})`,
      `way["man_made"="works"](${bboxStr})`,
    ],
    distribution_center: [
      `node["building"="warehouse"]["operator"](${bboxStr})`,
      `way["building"="warehouse"]["operator"](${bboxStr})`,
      `node["industrial"="warehouse"]["operator"](${bboxStr})`,
      `way["industrial"="warehouse"]["operator"](${bboxStr})`,
    ],
    manufacturing_hub: [
      `node["landuse"="industrial"](${bboxStr})`,
      `way["landuse"="industrial"](${bboxStr})`,
      `relation["landuse"="industrial"](${bboxStr})`,
    ],
    inland_port: [
      `node["waterway"="dock"](${bboxStr})`,
      `way["waterway"="dock"](${bboxStr})`,
      `node["harbour"="yes"]["seamark:type"!="harbour"](${bboxStr})`,
    ],
    border_crossing: [
      `node["barrier"="border_control"](${bboxStr})`,
      `node["border_type"="customs"](${bboxStr})`,
      `way["barrier"="border_control"](${bboxStr})`,
    ],
  };

  const filters = tagFilters[facilityType] ?? tagFilters['warehouse'];
  const union = filters.join(';\n  ');

  return `[out:json][timeout:60];
(
  ${union};
);
out center body ${limit};`;
}

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function parseOverpassElement(
  el: OverpassElement,
  facilityType: string,
  source: string
): NormalizedFacility | null {
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (lat == null || lng == null) return null;

  const tags = el.tags ?? {};
  const name =
    tags['name'] ||
    tags['name:en'] ||
    tags['operator'] ||
    tags['description'] ||
    `${facilityType}-${el.type}-${el.id}`;

  return {
    id: `osm-${el.type}-${el.id}`,
    name,
    lat,
    lng,
    country: tags['addr:country'] || tags['is_in:country'] || '',
    type: facilityType,
    source,
    tags: Object.keys(tags).length > 0 ? tags : undefined,
  };
}

function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        fields.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
  }
  fields.push(current);
  return fields;
}

// --- Tools ---

export const discoverFacilitiesOverpass = tool({
  description:
    'Discover logistics facilities from OpenStreetMap via Overpass API. Searches by facility type within a geographic bounding box. Supported types: seaport, airport, rail_terminal, warehouse, granary, factory, distribution_center, manufacturing_hub, inland_port, border_crossing.',
  inputSchema: z.object({
    facilityType: z
      .enum([
        'seaport',
        'airport',
        'rail_terminal',
        'distribution_center',
        'warehouse',
        'inland_port',
        'border_crossing',
        'factory',
        'granary',
        'manufacturing_hub',
      ])
      .describe('Type of logistics facility to search for'),
    bbox: z
      .object({
        south: z.number().describe('Southern latitude boundary'),
        west: z.number().describe('Western longitude boundary'),
        north: z.number().describe('Northern latitude boundary'),
        east: z.number().describe('Eastern longitude boundary'),
      })
      .describe('Geographic bounding box to search within'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .default(50)
      .describe('Maximum number of results to return'),
  }),
  execute: async (input) => {
    try {
      const query = buildOverpassQuery(input.facilityType, input.bbox, input.limit);

      const response = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: OSM_HEADERS,
        body: `data=${encodeURIComponent(query)}`,
      });

      if (!response.ok) {
        return {
          source: 'overpass-api',
          facilityType: input.facilityType,
          facilities: [],
          count: 0,
          error: `Overpass API returned ${response.status}: ${response.statusText}`,
          retrievedAt: new Date().toISOString(),
        };
      }

      const data = await response.json();
      const elements: OverpassElement[] = data.elements ?? [];

      const facilities = elements
        .map((el) => parseOverpassElement(el, input.facilityType, 'openstreetmap'))
        .filter((f): f is NormalizedFacility => f !== null)
        .slice(0, input.limit);

      return {
        source: 'overpass-api',
        facilityType: input.facilityType,
        facilities,
        count: facilities.length,
        bbox: input.bbox,
        retrievedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        source: 'overpass-api',
        facilityType: input.facilityType,
        facilities: [],
        count: 0,
        error: `Failed to query Overpass API: ${err instanceof Error ? err.message : String(err)}`,
        retrievedAt: new Date().toISOString(),
      };
    }
  },
});

export const discoverAirportsOurAirports = tool({
  description:
    'Discover airports from the OurAirports open dataset (CSV). Filters by country ISO code, airport type, and region. Data is cached in memory for the session to avoid re-downloading the ~9MB CSV.',
  inputSchema: z.object({
    country: z
      .string()
      .optional()
      .describe('ISO country code to filter by (e.g., "US", "DE", "JP")'),
    type: z
      .enum(['large_airport', 'medium_airport', 'small_airport', 'heliport', 'seaplane_base'])
      .optional()
      .describe('Airport type filter'),
    region: z
      .string()
      .optional()
      .describe('ISO region code to filter by (e.g., "US-CA", "DE-BY")'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .default(50)
      .describe('Maximum number of results to return'),
  }),
  execute: async (input) => {
    try {
      const now = Date.now();
      if (!airportsCsvCache || now - airportsCsvTimestamp > AIRPORTS_CACHE_TTL_MS) {
        const response = await fetch(
          'https://davidmegginson.github.io/ourairports-data/airports.csv',
          { headers: { 'User-Agent': 'SupplyChainIntelligence/1.0' } }
        );
        if (!response.ok) {
          return {
            source: 'ourairports',
            facilities: [],
            count: 0,
            error: `Failed to fetch airports CSV: ${response.status} ${response.statusText}`,
            retrievedAt: new Date().toISOString(),
          };
        }
        airportsCsvCache = await response.text();
        airportsCsvTimestamp = now;
      }

      const lines = airportsCsvCache.split('\n');
      if (lines.length < 2) {
        return {
          source: 'ourairports',
          facilities: [],
          count: 0,
          error: 'CSV appears empty or malformed',
          retrievedAt: new Date().toISOString(),
        };
      }

      const header = parseCsvRow(lines[0]);
      const colIndex = (name: string) => header.indexOf(name);

      const idxId = colIndex('id');
      const idxIdent = colIndex('ident');
      const idxType = colIndex('type');
      const idxName = colIndex('name');
      const idxLat = colIndex('latitude_deg');
      const idxLng = colIndex('longitude_deg');
      const idxCountry = colIndex('iso_country');
      const idxRegion = colIndex('iso_region');

      const facilities: NormalizedFacility[] = [];

      for (let i = 1; i < lines.length && facilities.length < input.limit; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const cols = parseCsvRow(line);

        if (input.country && cols[idxCountry] !== input.country) continue;
        if (input.type && cols[idxType] !== input.type) continue;
        if (input.region && cols[idxRegion] !== input.region) continue;

        const lat = parseFloat(cols[idxLat]);
        const lng = parseFloat(cols[idxLng]);
        if (isNaN(lat) || isNaN(lng)) continue;

        facilities.push({
          id: `ourairports-${cols[idxId] || cols[idxIdent]}`,
          name: cols[idxName] || cols[idxIdent] || `airport-${cols[idxId]}`,
          lat,
          lng,
          country: cols[idxCountry] || '',
          type: 'airport',
          source: 'ourairports',
        });
      }

      return {
        source: 'ourairports',
        facilities,
        count: facilities.length,
        filters: {
          country: input.country ?? null,
          type: input.type ?? null,
          region: input.region ?? null,
        },
        retrievedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        source: 'ourairports',
        facilities: [],
        count: 0,
        error: `Failed to process airports data: ${err instanceof Error ? err.message : String(err)}`,
        retrievedAt: new Date().toISOString(),
      };
    }
  },
});

export const discoverSeaportsOverpass = tool({
  description:
    'Discover seaports and harbours from OpenStreetMap via Overpass API. Queries for seamark:type=harbour, harbour=yes, landuse=port, and industrial=port tags within a bounding box.',
  inputSchema: z.object({
    bbox: z
      .object({
        south: z.number().describe('Southern latitude boundary'),
        west: z.number().describe('Western longitude boundary'),
        north: z.number().describe('Northern latitude boundary'),
        east: z.number().describe('Eastern longitude boundary'),
      })
      .describe('Geographic bounding box to search within'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .default(50)
      .describe('Maximum number of results to return'),
  }),
  execute: async (input) => {
    try {
      const bboxStr = `${input.bbox.south},${input.bbox.west},${input.bbox.north},${input.bbox.east}`;
      const query = `[out:json][timeout:60];
(
  node["seamark:type"="harbour"](${bboxStr});
  way["seamark:type"="harbour"](${bboxStr});
  node["harbour"="yes"](${bboxStr});
  way["harbour"="yes"](${bboxStr});
  way["landuse"="port"](${bboxStr});
  way["industrial"="port"](${bboxStr});
  relation["landuse"="port"](${bboxStr});
  relation["industrial"="port"](${bboxStr});
);
out center body ${input.limit};`;

      const response = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: OSM_HEADERS,
        body: `data=${encodeURIComponent(query)}`,
      });

      if (!response.ok) {
        return {
          source: 'overpass-api-seaports',
          facilities: [],
          count: 0,
          error: `Overpass API returned ${response.status}: ${response.statusText}`,
          retrievedAt: new Date().toISOString(),
        };
      }

      const data = await response.json();
      const elements: OverpassElement[] = data.elements ?? [];

      const facilities = elements
        .map((el) => parseOverpassElement(el, 'seaport', 'openstreetmap'))
        .filter((f): f is NormalizedFacility => f !== null)
        .slice(0, input.limit);

      return {
        source: 'overpass-api-seaports',
        facilities,
        count: facilities.length,
        bbox: input.bbox,
        retrievedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        source: 'overpass-api-seaports',
        facilities: [],
        count: 0,
        error: `Failed to query Overpass API: ${err instanceof Error ? err.message : String(err)}`,
        retrievedAt: new Date().toISOString(),
      };
    }
  },
});

export const discoverRailTerminals = tool({
  description:
    'Discover freight rail terminals and railway yards from OpenStreetMap via Overpass API. Queries for railway=station with freight/industrial usage and railway=yard tags within a bounding box.',
  inputSchema: z.object({
    bbox: z
      .object({
        south: z.number().describe('Southern latitude boundary'),
        west: z.number().describe('Western longitude boundary'),
        north: z.number().describe('Northern latitude boundary'),
        east: z.number().describe('Eastern longitude boundary'),
      })
      .describe('Geographic bounding box to search within'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .default(50)
      .describe('Maximum number of results to return'),
  }),
  execute: async (input) => {
    try {
      const bboxStr = `${input.bbox.south},${input.bbox.west},${input.bbox.north},${input.bbox.east}`;
      const query = `[out:json][timeout:60];
(
  node["railway"="station"]["usage"="freight"](${bboxStr});
  node["railway"="station"]["usage"="industrial"](${bboxStr});
  way["railway"="station"]["usage"="freight"](${bboxStr});
  way["railway"="station"]["usage"="industrial"](${bboxStr});
  node["railway"="yard"](${bboxStr});
  way["railway"="yard"](${bboxStr});
  node["railway"="halt"]["usage"="freight"](${bboxStr});
  way["railway"="halt"]["usage"="freight"](${bboxStr});
  node["landuse"="railway"]["service"="yard"](${bboxStr});
  way["landuse"="railway"]["service"="yard"](${bboxStr});
);
out center body ${input.limit};`;

      const response = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: OSM_HEADERS,
        body: `data=${encodeURIComponent(query)}`,
      });

      if (!response.ok) {
        return {
          source: 'overpass-api-rail',
          facilities: [],
          count: 0,
          error: `Overpass API returned ${response.status}: ${response.statusText}`,
          retrievedAt: new Date().toISOString(),
        };
      }

      const data = await response.json();
      const elements: OverpassElement[] = data.elements ?? [];

      const facilities = elements
        .map((el) => parseOverpassElement(el, 'rail_terminal', 'openstreetmap'))
        .filter((f): f is NormalizedFacility => f !== null)
        .slice(0, input.limit);

      return {
        source: 'overpass-api-rail',
        facilities,
        count: facilities.length,
        bbox: input.bbox,
        retrievedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        source: 'overpass-api-rail',
        facilities: [],
        count: 0,
        error: `Failed to query Overpass API: ${err instanceof Error ? err.message : String(err)}`,
        retrievedAt: new Date().toISOString(),
      };
    }
  },
});

export const fetchFacilityDetails = tool({
  description:
    'Enrich a facility with location details using Nominatim reverse geocoding. Given lat/lng coordinates, returns country, region, city, and full address. Note: Nominatim rate limit is 1 request per second.',
  inputSchema: z.object({
    lat: z.number().describe('Latitude of the facility'),
    lng: z.number().describe('Longitude of the facility'),
    facilityId: z
      .string()
      .optional()
      .describe('Optional facility ID to include in the response for correlation'),
  }),
  execute: async (input) => {
    try {
      const url = new URL('https://nominatim.openstreetmap.org/reverse');
      url.searchParams.set('format', 'json');
      url.searchParams.set('lat', String(input.lat));
      url.searchParams.set('lon', String(input.lng));
      url.searchParams.set('zoom', '10');
      url.searchParams.set('addressdetails', '1');

      const response = await fetch(url.toString(), {
        headers: NOMINATIM_HEADERS,
      });

      if (!response.ok) {
        return {
          source: 'nominatim',
          facilityId: input.facilityId ?? null,
          lat: input.lat,
          lng: input.lng,
          details: null,
          error: `Nominatim returned ${response.status}: ${response.statusText}`,
          retrievedAt: new Date().toISOString(),
        };
      }

      const data = await response.json();
      const address = data.address ?? {};

      return {
        source: 'nominatim',
        facilityId: input.facilityId ?? null,
        lat: input.lat,
        lng: input.lng,
        details: {
          displayName: data.display_name ?? '',
          country: address.country ?? '',
          countryCode: (address.country_code ?? '').toUpperCase(),
          state: address.state ?? '',
          region: address.region ?? address.state ?? '',
          city: address.city ?? address.town ?? address.village ?? '',
          suburb: address.suburb ?? '',
          postcode: address.postcode ?? '',
          road: address.road ?? '',
        },
        retrievedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        source: 'nominatim',
        facilityId: input.facilityId ?? null,
        lat: input.lat,
        lng: input.lng,
        details: null,
        error: `Failed to reverse geocode: ${err instanceof Error ? err.message : String(err)}`,
        retrievedAt: new Date().toISOString(),
      };
    }
  },
});

// --- Export all discovery tools ---

export const discoveryTools = {
  discoverFacilitiesOverpass,
  discoverAirportsOurAirports,
  discoverSeaportsOverpass,
  discoverRailTerminals,
  fetchFacilityDetails,
} as const;
