import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db/client';
import { eventBus } from '@/lib/events/bus';
import type { InMemoryEventBus } from '@/lib/events/bus';

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const limit = Math.min(parseInt(params.get('limit') ?? '50'), 200);

  // 1. Grab any in-memory events from the event bus (live session activity)
  const bus = eventBus as InMemoryEventBus;
  const memoryEvents = bus.getRecentEvents(limit).map(e => ({
    id: e.id,
    type: e.type,
    timestamp: e.timestamp,
    source: e.source,
    payload: e.payload as Record<string, unknown>,
  }));

  // 2. Pull real events from the database to fill gaps the in-memory bus misses
  const [discoveryRuns, recentNodes, degradedNodes, disruptedEdges] = await Promise.all([
    // Recent discovery runs (completed, failed, running)
    prisma.discoveryRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: 20,
    }),
    // Recently discovered facility nodes (last 24h)
    prisma.facilityNode.findMany({
      where: { discoveredAt: { gte: new Date(Date.now() - 86400_000) } },
      orderBy: { discoveredAt: 'desc' },
      take: 30,
      select: { id: true, name: true, type: true, region: true, country: true, source: true, discoveredAt: true },
    }),
    // Nodes with degraded or offline status
    prisma.facilityNode.findMany({
      where: { status: { in: ['degraded', 'offline', 'disrupted'] } },
      take: 20,
      select: { id: true, name: true, type: true, region: true, status: true, congestionLevel: true, updatedAt: true },
    }),
    // Edges with active disruptions
    prisma.logisticsEdge.findMany({
      where: { activeDisruptions: { isEmpty: false } },
      take: 20,
      select: {
        id: true, mode: true, activeDisruptions: true, congestionLevel: true, riskScore: true,
        fromNode: { select: { name: true, region: true } },
        toNode: { select: { name: true, region: true } },
        updatedAt: true,
      },
    }),
  ]);

  // Convert DB records into event-like objects
  const dbEvents: Array<{
    id: string;
    type: string;
    timestamp: Date;
    source: string;
    payload: Record<string, unknown>;
  }> = [];

  // Discovery run events
  for (const run of discoveryRuns) {
    const type = run.status === 'completed' ? 'discovery.completed'
      : run.status === 'failed' ? 'discovery.failed'
      : 'discovery.started';
    dbEvents.push({
      id: `dr-${run.id}`,
      type,
      timestamp: run.completedAt ?? run.startedAt,
      source: run.source,
      payload: {
        runId: run.id,
        facilityType: run.facilityType,
        region: run.region,
        nodesFound: run.nodesFound,
        nodesCreated: run.nodesCreated,
        edgesCreated: run.edgesCreated,
        error: run.error,
        status: run.status,
      },
    });
  }

  // Recently discovered nodes
  for (const node of recentNodes) {
    dbEvents.push({
      id: `node-${node.id}`,
      type: 'graph.node.created',
      timestamp: node.discoveredAt,
      source: node.source,
      payload: {
        name: node.name,
        type: node.type,
        region: node.region,
        country: node.country,
      },
    });
  }

  // Disrupted/degraded nodes
  for (const node of degradedNodes) {
    dbEvents.push({
      id: `disrupted-${node.id}`,
      type: 'disruption.detected',
      timestamp: node.updatedAt,
      source: 'facility-monitor',
      payload: {
        name: node.name,
        type: node.type,
        region: node.region,
        status: node.status,
        congestionLevel: node.congestionLevel,
        description: `${node.name} is ${node.status} (congestion: ${(node.congestionLevel * 100).toFixed(0)}%)`,
      },
    });
  }

  // Disrupted edges
  for (const edge of disruptedEdges) {
    dbEvents.push({
      id: `edge-disruption-${edge.id}`,
      type: 'disruption.detected',
      timestamp: edge.updatedAt,
      source: 'route-monitor',
      payload: {
        description: `${edge.mode} route ${edge.fromNode.name} → ${edge.toNode.name} disrupted`,
        mode: edge.mode,
        from: edge.fromNode.name,
        to: edge.toNode.name,
        fromRegion: edge.fromNode.region,
        toRegion: edge.toNode.region,
        disruptions: edge.activeDisruptions,
        congestionLevel: edge.congestionLevel,
        riskScore: edge.riskScore,
      },
    });
  }

  // Merge in-memory events with DB events, deduplicate by id, sort by timestamp desc
  const allEventsMap = new Map<string, typeof dbEvents[number]>();
  for (const ev of dbEvents) allEventsMap.set(ev.id, ev);
  // In-memory events take priority (fresher)
  for (const ev of memoryEvents) allEventsMap.set(ev.id, ev);

  const merged = Array.from(allEventsMap.values())
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, limit);

  return Response.json({ events: merged });
}
