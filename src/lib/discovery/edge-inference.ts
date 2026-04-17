import { prisma } from '@/lib/db/client';
import { upsertEdge } from '@/lib/graph/db-repository';
import type { GraphNode, GraphEdge } from '@/lib/graph/types';
import { logisticsGraph } from '@/lib/graph/graph';

// Haversine distance in km
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Speed assumptions by mode (km/h)
const MODE_SPEEDS: Record<string, number> = {
  maritime: 35,   // ~19 knots average container ship
  air: 850,
  rail: 60,
  road: 65,
  pipeline: 5,
};

// Cost per km per TEU by mode (USD)
const MODE_COST_PER_KM: Record<string, number> = {
  maritime: 0.05,
  air: 4.50,
  rail: 0.15,
  road: 0.80,
  pipeline: 0.02,
};

function inferMode(from: GraphNode, to: GraphNode): GraphEdge['mode'] {
  // Both seaports → maritime
  if (from.type === 'seaport' && to.type === 'seaport') return 'maritime';
  // Both airports → air
  if (from.type === 'airport' && to.type === 'airport') return 'air';
  // Both rail → rail
  if (from.type === 'rail_terminal' && to.type === 'rail_terminal') return 'rail';
  // Port to inland facility → road
  if (from.type === 'seaport' || to.type === 'seaport') return 'road';
  // Airport to anything → road (ground transport to/from airport)
  if (from.type === 'airport' || to.type === 'airport') return 'road';
  // Rail to factory/warehouse → rail
  if (from.type === 'rail_terminal' || to.type === 'rail_terminal') return 'rail';
  return 'road';
}

function makeEdge(from: GraphNode, to: GraphNode): GraphEdge {
  const dist = haversineKm(from.lat, from.lng, to.lat, to.lng);
  const mode = inferMode(from, to);
  const speed = MODE_SPEEDS[mode];
  const durationHours = dist / speed;
  const costUsd = dist * MODE_COST_PER_KM[mode];

  return {
    id: `edge-${from.id}-${to.id}-${mode}`,
    fromNodeId: from.id,
    toNodeId: to.id,
    mode,
    distanceKm: Math.round(dist),
    baseDurationHours: Math.round(durationHours * 10) / 10,
    currentDurationHours: Math.round(durationHours * 10) / 10,
    baseCostUsd: Math.round(costUsd),
    currentCostUsd: Math.round(costUsd),
    reliability: 0.9,
    congestionLevel: 0,
    riskScore: 0.1,
    capacity: 10000,
    activeDisruptions: [],
    metadata: { inferred: true, inferredAt: new Date().toISOString() },
  };
}

interface InferEdgesOptions {
  region?: string;
  maxDistanceKm?: number;
  facilityTypes?: string[];
}

/**
 * Infer edges between discovered facilities based on proximity and type rules.
 *
 * Rules:
 * - Seaport ↔ Seaport: connect if within 2000km (maritime lanes)
 * - Airport ↔ Airport: connect large/medium airports within 5000km (air routes)
 * - Seaport ↔ Nearby facilities: connect within 200km (road feeder)
 * - Airport ↔ Nearby facilities: connect within 150km (road feeder)
 * - Rail ↔ Rail: connect within 500km
 * - Rail/Factory/Warehouse: connect within 100km (last mile)
 */
export async function inferEdges(options?: InferEdgesOptions): Promise<{ created: number; skipped: number }> {
  const allNodes = logisticsGraph.getAllNodes();
  const existingEdgeKeys = new Set(
    logisticsGraph.getAllEdges().map(e => `${e.fromNodeId}|${e.toNodeId}`)
  );

  let nodes = allNodes;
  if (options?.region) {
    nodes = nodes.filter(n => n.region === options.region);
  }
  if (options?.facilityTypes?.length) {
    nodes = nodes.filter(n => options.facilityTypes!.includes(n.type));
  }

  const maxDist = options?.maxDistanceKm ?? 5000;

  // Group by type for efficient matching
  const byType: Record<string, GraphNode[]> = {};
  for (const n of nodes) {
    (byType[n.type] ??= []).push(n);
  }

  const edgesToCreate: GraphEdge[] = [];

  function addEdgeIfNew(from: GraphNode, to: GraphNode, maxKm: number) {
    if (from.id === to.id) return;
    const key = `${from.id}|${to.id}`;
    const reverseKey = `${to.id}|${from.id}`;
    if (existingEdgeKeys.has(key) || existingEdgeKeys.has(reverseKey)) return;

    const dist = haversineKm(from.lat, from.lng, to.lat, to.lng);
    if (dist > maxKm || dist > maxDist) return;

    const edge = makeEdge(from, to);
    edgesToCreate.push(edge);
    existingEdgeKeys.add(key);
  }

  // Seaport ↔ Seaport (maritime lanes, within 2000km)
  const seaports = byType['seaport'] ?? [];
  for (let i = 0; i < seaports.length; i++) {
    for (let j = i + 1; j < seaports.length; j++) {
      addEdgeIfNew(seaports[i], seaports[j], 2000);
    }
  }

  // Airport ↔ Airport (air routes, within 5000km)
  const airports = byType['airport'] ?? [];
  for (let i = 0; i < airports.length; i++) {
    for (let j = i + 1; j < airports.length; j++) {
      addEdgeIfNew(airports[i], airports[j], 5000);
    }
  }

  // Rail ↔ Rail (within 500km)
  const rails = byType['rail_terminal'] ?? [];
  for (let i = 0; i < rails.length; i++) {
    for (let j = i + 1; j < rails.length; j++) {
      addEdgeIfNew(rails[i], rails[j], 500);
    }
  }

  // Seaport → nearby non-seaport facilities (road feeder, within 200km)
  const inlandFacilities = nodes.filter(n => n.type !== 'seaport' && n.type !== 'airport');
  for (const port of seaports) {
    for (const facility of inlandFacilities) {
      addEdgeIfNew(port, facility, 200);
    }
  }

  // Airport → nearby non-airport facilities (road feeder, within 150km)
  for (const airport of airports) {
    for (const facility of inlandFacilities) {
      addEdgeIfNew(airport, facility, 150);
    }
  }

  // Factory/Warehouse/DC ↔ nearest rail (within 100km)
  const lastMileTypes = ['factory', 'warehouse', 'distribution_center', 'granary', 'manufacturing_hub'];
  const lastMileFacilities = nodes.filter(n => lastMileTypes.includes(n.type));
  for (const fac of lastMileFacilities) {
    for (const rail of rails) {
      addEdgeIfNew(fac, rail, 100);
    }
  }

  // Persist in batches
  let created = 0;
  let skipped = 0;
  for (let i = 0; i < edgesToCreate.length; i += 50) {
    const batch = edgesToCreate.slice(i, i + 50);
    await Promise.all(batch.map(async (edge) => {
      try {
        await upsertEdge(edge, 'inferred');
        created++;
      } catch {
        skipped++;
      }
    }));
  }

  console.log(`[edge-inference] Created ${created} edges, skipped ${skipped}`);
  return { created, skipped };
}
