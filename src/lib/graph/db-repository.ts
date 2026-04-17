import { prisma } from '@/lib/db/client';
import { logisticsGraph } from './graph';
import type { GraphNode, GraphEdge } from './types';

// Load all nodes and edges from PostgreSQL into the in-memory graph
export async function loadGraphFromDb(): Promise<{ nodes: number; edges: number }> {
  const [dbNodes, dbEdges] = await Promise.all([
    prisma.facilityNode.findMany(),
    prisma.logisticsEdge.findMany(),
  ]);

  const nodes: GraphNode[] = dbNodes.map(n => ({
    id: n.id,
    type: n.type as GraphNode['type'],
    name: n.name,
    lat: n.lat,
    lng: n.lng,
    region: n.region,
    country: n.country,
    status: n.status as GraphNode['status'],
    congestionLevel: n.congestionLevel,
    processingTimeHours: n.processingTimeHours,
    capacity: n.capacity,
    utilization: n.utilization,
    metadata: n.metadata as Record<string, unknown>,
  }));

  const edges: GraphEdge[] = dbEdges.map(e => ({
    id: e.id,
    fromNodeId: e.fromNodeId,
    toNodeId: e.toNodeId,
    mode: e.mode as GraphEdge['mode'],
    distanceKm: e.distanceKm,
    baseDurationHours: e.baseDurationHours,
    currentDurationHours: e.currentDurationHours,
    baseCostUsd: e.baseCostUsd,
    currentCostUsd: e.currentCostUsd,
    reliability: e.reliability,
    congestionLevel: e.congestionLevel,
    riskScore: e.riskScore,
    capacity: e.capacity,
    activeDisruptions: e.activeDisruptions,
    metadata: e.metadata as Record<string, unknown>,
  }));

  logisticsGraph.loadNodes(nodes);
  logisticsGraph.loadEdges(edges);

  return { nodes: nodes.length, edges: edges.length };
}

// Upsert a node into PostgreSQL (and the in-memory graph)
export async function upsertNode(node: GraphNode, source: string, sourceId?: string): Promise<void> {
  await prisma.facilityNode.upsert({
    where: { id: node.id },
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
      metadata: node.metadata as any,
      source,
      sourceId: sourceId ?? null,
    },
    update: {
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
      metadata: node.metadata as any,
      lastVerified: new Date(),
    },
  });
  logisticsGraph.addNode(node);
}

// Upsert an edge into PostgreSQL (and the in-memory graph)
export async function upsertEdge(edge: GraphEdge, source: string): Promise<void> {
  await prisma.logisticsEdge.upsert({
    where: { id: edge.id },
    create: {
      id: edge.id,
      fromNodeId: edge.fromNodeId,
      toNodeId: edge.toNodeId,
      mode: edge.mode,
      distanceKm: edge.distanceKm,
      baseDurationHours: edge.baseDurationHours,
      currentDurationHours: edge.currentDurationHours,
      baseCostUsd: edge.baseCostUsd,
      currentCostUsd: edge.currentCostUsd,
      reliability: edge.reliability,
      congestionLevel: edge.congestionLevel,
      riskScore: edge.riskScore,
      capacity: edge.capacity,
      activeDisruptions: edge.activeDisruptions,
      metadata: edge.metadata as any,
      source,
    },
    update: {
      distanceKm: edge.distanceKm,
      baseDurationHours: edge.baseDurationHours,
      currentDurationHours: edge.currentDurationHours,
      baseCostUsd: edge.baseCostUsd,
      currentCostUsd: edge.currentCostUsd,
      reliability: edge.reliability,
      congestionLevel: edge.congestionLevel,
      riskScore: edge.riskScore,
      capacity: edge.capacity,
      activeDisruptions: edge.activeDisruptions,
      metadata: edge.metadata as any,
    },
  });
  logisticsGraph.addEdge(edge);
}

// Bulk insert nodes (for initial data ingestion)
export async function bulkUpsertNodes(nodes: GraphNode[], source: string): Promise<number> {
  let created = 0;
  // Use batches of 100 to avoid overwhelming the DB
  for (let i = 0; i < nodes.length; i += 100) {
    const batch = nodes.slice(i, i + 100);
    await Promise.all(batch.map(async (node) => {
      try {
        await upsertNode(node, source);
        created++;
      } catch {
        // skip duplicates or invalid nodes
      }
    }));
  }
  return created;
}

// Bulk insert edges
export async function bulkUpsertEdges(edges: GraphEdge[], source: string): Promise<number> {
  let created = 0;
  for (let i = 0; i < edges.length; i += 100) {
    const batch = edges.slice(i, i + 100);
    await Promise.all(batch.map(async (edge) => {
      try {
        await upsertEdge(edge, source);
        created++;
      } catch {
        // skip if from/to nodes don't exist
      }
    }));
  }
  return created;
}

// Get graph stats from DB
export async function getDbGraphStats() {
  const [nodeCount, edgeCount, byType, bySource] = await Promise.all([
    prisma.facilityNode.count(),
    prisma.logisticsEdge.count(),
    prisma.facilityNode.groupBy({ by: ['type'], _count: true }),
    prisma.facilityNode.groupBy({ by: ['source'], _count: true }),
  ]);
  return {
    nodeCount,
    edgeCount,
    byType: Object.fromEntries(byType.map(t => [t.type, t._count])),
    bySource: Object.fromEntries(bySource.map(s => [s.source, s._count])),
  };
}
