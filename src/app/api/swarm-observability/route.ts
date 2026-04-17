import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db/client';
import { swarmObservability } from '@/lib/swarm/observability';

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const swarmId = params.get('swarmId');
  const logLimit = Math.min(parseInt(params.get('logLimit') ?? '100'), 500);

  // 1. In-memory swarm metrics (live session)
  const metrics = swarmObservability.getAllMetrics();
  const logs = swarmId
    ? swarmObservability.getSwarmLogs(swarmId, logLimit)
    : swarmObservability.getRecentLogs(logLimit);

  const active = metrics.filter(m => !m.endTime);
  const completed = metrics.filter(m => m.endTime);

  // 2. DB-backed discovery runs as proxy for swarm activity history
  const [discoveryRuns, nodeStats, edgeCount] = await Promise.all([
    prisma.discoveryRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: 20,
    }),
    prisma.facilityNode.groupBy({
      by: ['source'],
      _count: true,
      orderBy: { _count: { source: 'desc' } },
    }),
    prisma.logisticsEdge.count(),
  ]);

  const runningRuns = discoveryRuns.filter(r => r.status === 'running');
  const completedRuns = discoveryRuns.filter(r => r.status === 'completed');
  const failedRuns = discoveryRuns.filter(r => r.status === 'failed');

  // Build DB-sourced log entries from discovery runs
  const dbLogs = discoveryRuns.flatMap(run => {
    const entries: Array<{
      timestamp: Date;
      level: string;
      swarmId: string;
      message: string;
    }> = [];

    entries.push({
      timestamp: run.startedAt,
      level: 'info',
      swarmId: 'discovery',
      message: `[${run.source}] Discovery started for ${run.facilityType ?? 'all'} in ${run.region ?? 'all regions'}`,
    });

    if (run.status === 'completed' && run.completedAt) {
      const durationSec = ((run.completedAt.getTime() - run.startedAt.getTime()) / 1000).toFixed(1);
      entries.push({
        timestamp: run.completedAt,
        level: 'info',
        swarmId: 'discovery',
        message: `[${run.source}] Completed: ${run.nodesFound} found, ${run.nodesCreated} created, ${run.edgesCreated} edges in ${durationSec}s`,
      });
    }

    if (run.status === 'failed' && run.completedAt) {
      entries.push({
        timestamp: run.completedAt,
        level: 'error',
        swarmId: 'discovery',
        message: `[${run.source}] Failed: ${run.error ?? 'unknown error'}`,
      });
    }

    return entries;
  });

  // Merge in-memory logs with DB logs, sort by timestamp desc
  const allLogs = [
    ...logs.map(l => ({
      timestamp: l.timestamp,
      level: l.level,
      swarmId: l.swarmId,
      message: l.message,
    })),
    ...dbLogs,
  ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, logLimit);

  // Convert completed discovery runs into "completed swarm" entries
  // so the UI has something to show even without in-memory swarm metrics
  const dbCompletedSwarms = completedRuns.map(run => ({
    swarmId: `discovery-${run.source}`,
    taskId: run.id,
    startTime: run.startedAt.toISOString(),
    endTime: run.completedAt?.toISOString() ?? run.startedAt.toISOString(),
    iterationCount: 1,
    qualityScore: run.nodesCreated > 0 ? Math.min(run.nodesCreated / Math.max(run.nodesFound, 1), 1) : 0,
    totalTokens: 0,
    nodesFound: run.nodesFound,
    nodesCreated: run.nodesCreated,
    edgesCreated: run.edgesCreated,
    source: run.source,
    region: run.region,
    facilityType: run.facilityType,
  }));

  // Active discovery runs as "active swarms"
  const dbActiveSwarms = runningRuns.map(run => ({
    swarmId: `discovery-${run.source}`,
    taskId: run.id,
    startTime: run.startedAt.toISOString(),
    iterationCount: 0,
    consensusScores: [],
    agentExecutions: [],
    totalInputTokens: 0,
    totalOutputTokens: 0,
    region: run.region,
    facilityType: run.facilityType,
    source: run.source,
    nodesFound: run.nodesFound,
    nodesCreated: run.nodesCreated,
  }));

  // 3. Tool call data (if specific swarm requested)
  const toolCalls = swarmId
    ? (() => {
        // Find the taskId for this swarmId from in-memory metrics
        const swarmMetric = metrics.find(m => m.swarmId === swarmId);
        if (!swarmMetric) return [];
        return swarmObservability.getToolCalls(swarmId, swarmMetric.taskId);
      })()
    : [];

  const toolStats = swarmId
    ? (() => {
        const swarmMetric = metrics.find(m => m.swarmId === swarmId);
        if (!swarmMetric) return [];
        return swarmObservability.getToolStats(swarmId, swarmMetric.taskId);
      })()
    : [];

  return Response.json({
    summary: {
      activeSwarms: active.length + runningRuns.length,
      completedSwarms: completed.length + completedRuns.length,
      failedSwarms: failedRuns.length,
      totalIterations: metrics.reduce((s, m) => s + m.iterationCount, 0) + completedRuns.length,
      totalTokens: metrics.reduce((s, m) => s + m.totalInputTokens + m.totalOutputTokens, 0),
      totalNodesDiscovered: nodeStats.reduce((s, g) => s + g._count, 0),
      totalEdges: edgeCount,
      sourceBreakdown: Object.fromEntries(nodeStats.map(s => [s.source, s._count])),
    },
    activeExecutions: [
      ...active.map(m => ({
        swarmId: m.swarmId,
        taskId: m.taskId,
        startTime: m.startTime,
        iterationCount: m.iterationCount,
        consensusScores: m.consensusScores,
        agentExecutions: m.agentExecutions.slice(-14).map(ae => ({
          ...ae,
          toolCalls: ae.toolCalls.map(tc => ({
            toolName: tc.toolName,
            durationMs: tc.durationMs,
            status: tc.status,
            error: tc.error,
            startTime: tc.startTime,
          })),
        })),
        totalInputTokens: m.totalInputTokens,
        totalOutputTokens: m.totalOutputTokens,
      })),
      ...dbActiveSwarms,
    ],
    recentCompleted: [
      ...completed.slice(-10).map(m => ({
        swarmId: m.swarmId,
        taskId: m.taskId,
        startTime: m.startTime,
        endTime: m.endTime,
        iterationCount: m.iterationCount,
        qualityScore: m.qualityScore,
        totalTokens: m.totalInputTokens + m.totalOutputTokens,
      })),
      ...dbCompletedSwarms,
    ],
    // Tool call details (when ?swarmId= is specified)
    ...(swarmId ? {
      toolCalls: toolCalls.map(tc => ({
        id: tc.id,
        agentRole: tc.agentRole,
        iteration: tc.iteration,
        toolName: tc.toolName,
        input: tc.input,
        output: tc.output,
        error: tc.error,
        durationMs: tc.durationMs,
        status: tc.status,
        startTime: tc.startTime,
        endTime: tc.endTime,
      })),
      toolStats,
    } : {}),
    logs: allLogs,
  });
}
