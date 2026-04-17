import { prisma } from '@/lib/db/client';
import { eventBus } from '@/lib/events/bus';
import { v4 as uuidv4 } from 'uuid';

export interface Disruption {
  id: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  type: 'congestion' | 'capacity' | 'connectivity' | 'coverage_gap' | 'risk';
  region: string;
  affectedNodes: number;
  affectedEdges: number;
  detectedAt: Date;
  metadata: Record<string, unknown>;
}

// Cache disruptions with a TTL so we're not hammering the DB on every poll
let cachedDisruptions: Disruption[] = [];
let lastDetectionTime = 0;
const DETECTION_INTERVAL_MS = 15_000; // re-analyze every 15s

/**
 * Analyze the real graph for disruption signals.
 * Runs structural queries against the actual facility/edge data.
 */
export async function detectDisruptions(): Promise<Disruption[]> {
  const now = Date.now();
  if (now - lastDetectionTime < DETECTION_INTERVAL_MS && cachedDisruptions.length > 0) {
    return cachedDisruptions;
  }

  const disruptions: Disruption[] = [];

  try {
    const [
      regionNodeCounts,
      regionEdgeCoverage,
      isolatedNodes,
      highDensityRegions,
      edgeModeBreakdown,
      totalNodes,
      totalEdges,
    ] = await Promise.all([
      // Nodes per region
      prisma.facilityNode.groupBy({
        by: ['region'],
        _count: true,
        orderBy: { _count: { region: 'desc' } },
      }),
      // Edges per region (via fromNode)
      prisma.$queryRawUnsafe<Array<{ region: string; edge_count: bigint }>>(
        `SELECT fn.region, COUNT(le.id) as edge_count
         FROM "FacilityNode" fn
         LEFT JOIN "LogisticsEdge" le ON le."fromNodeId" = fn.id
         GROUP BY fn.region
         ORDER BY edge_count DESC`
      ),
      // Nodes with no outgoing AND no incoming edges (isolated)
      prisma.$queryRawUnsafe<Array<{ region: string; isolated_count: bigint }>>(
        `SELECT fn.region, COUNT(*) as isolated_count
         FROM "FacilityNode" fn
         WHERE NOT EXISTS (SELECT 1 FROM "LogisticsEdge" le WHERE le."fromNodeId" = fn.id)
           AND NOT EXISTS (SELECT 1 FROM "LogisticsEdge" le WHERE le."toNodeId" = fn.id)
         GROUP BY fn.region
         HAVING COUNT(*) > 5
         ORDER BY isolated_count DESC
         LIMIT 10`
      ),
      // Regions with very high node density (potential congestion)
      prisma.$queryRawUnsafe<Array<{ region: string; node_count: bigint; type_count: bigint }>>(
        `SELECT region, COUNT(*) as node_count, COUNT(DISTINCT type) as type_count
         FROM "FacilityNode"
         GROUP BY region
         HAVING COUNT(*) > 500
         ORDER BY node_count DESC`
      ),
      // Edge mode distribution
      prisma.logisticsEdge.groupBy({
        by: ['mode'],
        _count: true,
        orderBy: { _count: { mode: 'desc' } },
      }),
      prisma.facilityNode.count(),
      prisma.logisticsEdge.count(),
    ]);

    const avgNodesPerRegion = totalNodes / Math.max(regionNodeCounts.length, 1);
    const avgEdgesPerRegion = totalEdges / Math.max(regionEdgeCoverage.length, 1);

    // 1. Coverage gap disruptions — regions with significantly fewer nodes than average
    const coveredRegions = new Set(regionNodeCounts.map(r => r.region));
    const edgeCoverageMap = new Map(
      regionEdgeCoverage.map(r => [r.region, Number(r.edge_count)])
    );

    for (const r of regionNodeCounts) {
      const nodeCount = r._count;
      const edgeCount = edgeCoverageMap.get(r.region) ?? 0;
      const connectivityRatio = edgeCount / Math.max(nodeCount, 1);

      // Region has nodes but very few edges — poorly connected
      if (nodeCount > 20 && connectivityRatio < 2) {
        disruptions.push({
          id: `coverage-gap-${r.region}`,
          title: `Low connectivity: ${r.region}`,
          description: `${nodeCount} nodes but only ${edgeCount} edges (ratio: ${connectivityRatio.toFixed(1)}). Network is fragmented.`,
          severity: connectivityRatio < 1 ? 'high' : 'medium',
          type: 'coverage_gap',
          region: r.region,
          affectedNodes: nodeCount,
          affectedEdges: edgeCount,
          detectedAt: new Date(),
          metadata: { connectivityRatio, nodeCount, edgeCount },
        });
      }
    }

    // 2. Isolated node disruptions — nodes with zero connections
    for (const r of isolatedNodes) {
      const count = Number(r.isolated_count);
      disruptions.push({
        id: `isolated-${r.region}`,
        title: `Isolated facilities: ${r.region}`,
        description: `${count} facilities have no route connections. They cannot participate in supply chain routing.`,
        severity: count > 50 ? 'high' : count > 20 ? 'medium' : 'low',
        type: 'connectivity',
        region: r.region,
        affectedNodes: count,
        affectedEdges: 0,
        detectedAt: new Date(),
        metadata: { isolatedCount: count },
      });
    }

    // 3. Congestion risk — regions with very high density
    for (const r of highDensityRegions) {
      const nodeCount = Number(r.node_count);
      const typeCount = Number(r.type_count);
      const edgeCount = edgeCoverageMap.get(r.region) ?? 0;
      const loadFactor = edgeCount / Math.max(nodeCount, 1);

      if (nodeCount > avgNodesPerRegion * 2) {
        disruptions.push({
          id: `density-${r.region}`,
          title: `High density hub: ${r.region}`,
          description: `${nodeCount} nodes (${typeCount} types), ${edgeCount} routes. ${(nodeCount / avgNodesPerRegion).toFixed(1)}x average density — congestion risk.`,
          severity: nodeCount > avgNodesPerRegion * 4 ? 'high' : 'medium',
          type: 'congestion',
          region: r.region,
          affectedNodes: nodeCount,
          affectedEdges: edgeCount,
          detectedAt: new Date(),
          metadata: { nodeCount, typeCount, loadFactor, avgNodesPerRegion },
        });
      }
    }

    // 4. Mode imbalance — if one transport mode dominates too heavily
    const totalModeEdges = edgeModeBreakdown.reduce((s, m) => s + m._count, 0);
    for (const mode of edgeModeBreakdown) {
      const pct = mode._count / Math.max(totalModeEdges, 1);
      if (pct > 0.7) {
        disruptions.push({
          id: `mode-imbalance-${mode.mode}`,
          title: `Transport mode concentration: ${mode.mode}`,
          description: `${(pct * 100).toFixed(0)}% of all routes are ${mode.mode}. Network is vulnerable to ${mode.mode}-specific disruptions.`,
          severity: pct > 0.85 ? 'high' : 'medium',
          type: 'risk',
          region: 'Global',
          affectedNodes: 0,
          affectedEdges: mode._count,
          detectedAt: new Date(),
          metadata: { mode: mode.mode, percentage: pct, edgeCount: mode._count },
        });
      }
    }

    // 5. Check for actual congestion/disruption fields on nodes and edges
    const [congestedNodes, disruptedEdges, degradedNodes] = await Promise.all([
      prisma.facilityNode.findMany({
        where: { congestionLevel: { gt: 0.5 } },
        take: 20,
        select: { id: true, name: true, type: true, region: true, congestionLevel: true },
      }),
      prisma.logisticsEdge.findMany({
        where: { activeDisruptions: { isEmpty: false } },
        take: 20,
        select: {
          id: true, mode: true, activeDisruptions: true, congestionLevel: true,
          fromNode: { select: { name: true, region: true } },
          toNode: { select: { name: true, region: true } },
        },
      }),
      prisma.facilityNode.findMany({
        where: { status: { not: 'operational' } },
        take: 20,
        select: { id: true, name: true, type: true, region: true, status: true, congestionLevel: true },
      }),
    ]);

    for (const node of congestedNodes) {
      disruptions.push({
        id: `congested-node-${node.id}`,
        title: `Congested: ${node.name}`,
        description: `${node.type} at ${(node.congestionLevel * 100).toFixed(0)}% congestion`,
        severity: node.congestionLevel > 0.8 ? 'critical' : 'high',
        type: 'congestion',
        region: node.region,
        affectedNodes: 1,
        affectedEdges: 0,
        detectedAt: new Date(),
        metadata: { nodeId: node.id, congestionLevel: node.congestionLevel },
      });
    }

    for (const node of degradedNodes) {
      disruptions.push({
        id: `degraded-node-${node.id}`,
        title: `${node.status}: ${node.name}`,
        description: `${node.type} in ${node.region} is ${node.status}`,
        severity: node.status === 'offline' ? 'critical' : 'high',
        type: 'risk',
        region: node.region,
        affectedNodes: 1,
        affectedEdges: 0,
        detectedAt: new Date(),
        metadata: { nodeId: node.id, status: node.status },
      });
    }

    for (const edge of disruptedEdges) {
      disruptions.push({
        id: `disrupted-edge-${edge.id}`,
        title: `Route disrupted: ${edge.fromNode.name} → ${edge.toNode.name}`,
        description: `${edge.mode} route affected by: ${edge.activeDisruptions.join(', ')}`,
        severity: 'high',
        type: 'risk',
        region: edge.fromNode.region,
        affectedNodes: 2,
        affectedEdges: 1,
        detectedAt: new Date(),
        metadata: { disruptions: edge.activeDisruptions },
      });
    }

    // Sort: critical first, then high, then by affected count
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    disruptions.sort((a, b) => {
      const diff = severityOrder[a.severity] - severityOrder[b.severity];
      if (diff !== 0) return diff;
      return (b.affectedNodes + b.affectedEdges) - (a.affectedNodes + a.affectedEdges);
    });

    // Publish new disruptions to the event bus
    for (const d of disruptions) {
      // Only publish if not already in the bus recently (avoid spamming)
      const existing = (eventBus as any).eventLog?.find?.(
        (e: any) => e.id === d.id
      );
      if (!existing) {
        await eventBus.publish({
          id: d.id,
          type: 'disruption.detected',
          timestamp: d.detectedAt,
          source: 'disruption-detector',
          payload: d,
          correlationId: uuidv4(),
        });
      }
    }

  } catch (err) {
    console.error('[disruption-detector] Analysis failed:', err);
  }

  cachedDisruptions = disruptions;
  lastDetectionTime = now;
  return disruptions;
}
