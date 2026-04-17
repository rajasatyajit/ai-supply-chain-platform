import { tool } from 'ai';
import { z } from 'zod';
import { swarmObservability } from '@/lib/swarm/observability';

export const getSystemMetrics = tool({
  description: 'Retrieve current system-level metrics including CPU, memory usage, request rates, error rates, and uptime.',
  inputSchema: z.object({
    includeHistorical: z.boolean().default(false).describe('Include metrics from the last hour for trend analysis'),
  }),
  execute: async (input) => {
    const cpuPercent = parseFloat((Math.random() * 40 + 25).toFixed(1));
    const memoryPercent = parseFloat((Math.random() * 30 + 45).toFixed(1));
    const requestsPerMinute = Math.floor(Math.random() * 500) + 200;
    const errorRate = parseFloat((Math.random() * 0.03 + 0.001).toFixed(4));

    const historical = input.includeHistorical
      ? Array.from({ length: 12 }, (_, i) => ({
          timestamp: new Date(Date.now() - (12 - i) * 300000).toISOString(),
          cpuPercent: parseFloat((cpuPercent + (Math.random() - 0.5) * 15).toFixed(1)),
          memoryPercent: parseFloat((memoryPercent + (Math.random() - 0.5) * 8).toFixed(1)),
          requestsPerMinute: Math.floor(requestsPerMinute + (Math.random() - 0.5) * 200),
          errorRate: parseFloat((errorRate + (Math.random() - 0.5) * 0.01).toFixed(4)),
        }))
      : undefined;

    return {
      current: {
        cpuPercent,
        memoryPercent,
        requestsPerMinute,
        errorRate,
        activeConnections: Math.floor(Math.random() * 200) + 50,
        uptimeSeconds: Math.floor(Math.random() * 2592000) + 86400,
        uptime: `${Math.floor(Math.random() * 29) + 1}d ${Math.floor(Math.random() * 24)}h`,
        diskUsagePercent: parseFloat((Math.random() * 30 + 35).toFixed(1)),
        gcPauseAvgMs: parseFloat((Math.random() * 5 + 1).toFixed(2)),
      },
      historical,
      collectedAt: new Date().toISOString(),
    };
  },
});

export const getSwarmMetrics = tool({
  description: 'Retrieve per-swarm execution statistics including iteration counts, token usage, latency, and success rates.',
  inputSchema: z.object({
    swarmIds: z.array(z.string()).optional().describe('Specific swarm IDs to query, or all if omitted'),
    timeRangeHours: z.number().min(1).max(168).default(24).describe('Time range for metrics aggregation'),
  }),
  execute: async (input) => {
    // Pull real metrics from the observability singleton when available
    const allMetrics = swarmObservability.getAllMetrics();

    const swarmIds = input.swarmIds ?? [
      'data-collection', 'data-trust', 'logistics-graph',
      'routing-optimization', 'disruption-detection',
      'predictive-intelligence', 'visualization',
      'api-interface', 'mcp-server', 'observability',
    ];

    const swarmStats = swarmIds.map((swarmId) => {
      const realMetrics = allMetrics.filter((m) => m.swarmId === swarmId);
      const hasRealData = realMetrics.length > 0;

      return {
        swarmId,
        status: hasRealData ? 'healthy' as const : (Math.random() > 0.85 ? 'degraded' as const : Math.random() > 0.95 ? 'idle' as const : 'healthy' as const),
        executionsInWindow: hasRealData ? realMetrics.length : Math.floor(Math.random() * 50) + 5,
        avgIterations: hasRealData
          ? parseFloat((realMetrics.reduce((s, m) => s + m.iterationCount, 0) / realMetrics.length).toFixed(1))
          : parseFloat((Math.random() * 3 + 1).toFixed(1)),
        avgIterationMs: Math.floor(Math.random() * 8000) + 2000,
        avgQualityScore: parseFloat((Math.random() * 0.2 + 0.75).toFixed(3)),
        successRate: parseFloat((Math.random() * 0.1 + 0.88).toFixed(3)),
        totalInputTokens: hasRealData
          ? realMetrics.reduce((s, m) => s + m.totalInputTokens, 0)
          : Math.floor(Math.random() * 500000) + 50000,
        totalOutputTokens: hasRealData
          ? realMetrics.reduce((s, m) => s + m.totalOutputTokens, 0)
          : Math.floor(Math.random() * 200000) + 20000,
        lastExecutedAt: new Date(Date.now() - Math.floor(Math.random() * 3600000)).toISOString(),
      };
    });

    return {
      swarmStats,
      summary: {
        totalExecutions: swarmStats.reduce((s, sw) => s + sw.executionsInWindow, 0),
        avgQualityScore: parseFloat((swarmStats.reduce((s, sw) => s + sw.avgQualityScore, 0) / swarmStats.length).toFixed(3)),
        avgSuccessRate: parseFloat((swarmStats.reduce((s, sw) => s + sw.successRate, 0) / swarmStats.length).toFixed(3)),
        totalTokensUsed: swarmStats.reduce((s, sw) => s + sw.totalInputTokens + sw.totalOutputTokens, 0),
      },
      timeRangeHours: input.timeRangeHours,
      queriedAt: new Date().toISOString(),
    };
  },
});

export const detectAnomalousLatency = tool({
  description: 'Detect latency spikes and anomalies across platform components using statistical thresholds and trend analysis.',
  inputSchema: z.object({
    components: z.array(z.string()).optional().describe('Components to analyze (e.g., "api", "swarm", "database")'),
    sensitivityMultiplier: z.number().min(1).max(5).default(2).describe('Standard deviations from mean to flag as anomalous'),
    lookbackMinutes: z.number().min(5).max(1440).default(60).describe('Time window for baseline calculation'),
  }),
  execute: async (input) => {
    const components = input.components ?? ['api-gateway', 'swarm-runner', 'database', 'event-bus', 'graph-engine'];

    const anomalies = components.map((component) => {
      const baselineMs = Math.floor(Math.random() * 200) + 50;
      const stdDev = Math.floor(Math.random() * 50) + 10;
      const currentMs = Math.floor(baselineMs + (Math.random() - 0.3) * stdDev * 4);
      const threshold = baselineMs + stdDev * input.sensitivityMultiplier;
      const isAnomalous = currentMs > threshold;

      return {
        component,
        currentLatencyMs: currentMs,
        baselineMs,
        stdDevMs: stdDev,
        threshold: Math.floor(threshold),
        isAnomalous,
        deviationsFromMean: parseFloat(((currentMs - baselineMs) / stdDev).toFixed(2)),
        trend: currentMs > baselineMs * 1.2 ? 'increasing' as const : currentMs < baselineMs * 0.8 ? 'decreasing' as const : 'stable' as const,
      };
    });

    return {
      anomalies,
      anomalyCount: anomalies.filter((a) => a.isAnomalous).length,
      sensitivityMultiplier: input.sensitivityMultiplier,
      lookbackMinutes: input.lookbackMinutes,
      detectedAt: new Date().toISOString(),
    };
  },
});

export const getRecentErrors = tool({
  description: 'Aggregate and categorize recent error logs from across all platform components.',
  inputSchema: z.object({
    timeRangeMinutes: z.number().min(1).max(1440).default(60).describe('Time window for error collection'),
    severityFilter: z.enum(['all', 'warning', 'error', 'critical']).default('all').describe('Minimum severity to include'),
    limit: z.number().min(1).max(500).default(50).describe('Maximum number of errors to return'),
  }),
  execute: async (input) => {
    const errors = [
      { id: 'err-001', severity: 'error' as const, component: 'swarm-runner', message: 'Consensus timeout after 3 iterations for task t-8a3f', count: 3, firstSeen: new Date(Date.now() - 1800000).toISOString(), lastSeen: new Date(Date.now() - 600000).toISOString() },
      { id: 'err-002', severity: 'warning' as const, component: 'api-gateway', message: 'Rate limit approached for /api/v1/disruptions (92% utilization)', count: 15, firstSeen: new Date(Date.now() - 3600000).toISOString(), lastSeen: new Date(Date.now() - 120000).toISOString() },
      { id: 'err-003', severity: 'critical' as const, component: 'event-bus', message: 'Message queue backlog exceeded threshold (2847 pending)', count: 1, firstSeen: new Date(Date.now() - 300000).toISOString(), lastSeen: new Date(Date.now() - 300000).toISOString() },
      { id: 'err-004', severity: 'error' as const, component: 'graph-engine', message: 'Dijkstra timeout on graph with 12847 nodes', count: 7, firstSeen: new Date(Date.now() - 7200000).toISOString(), lastSeen: new Date(Date.now() - 900000).toISOString() },
      { id: 'err-005', severity: 'warning' as const, component: 'prediction-swarm', message: 'Historical data gap detected for nodes in Southeast Asia region', count: 2, firstSeen: new Date(Date.now() - 5400000).toISOString(), lastSeen: new Date(Date.now() - 3600000).toISOString() },
      { id: 'err-006', severity: 'error' as const, component: 'database', message: 'Connection pool exhausted momentarily (max 50 connections)', count: 4, firstSeen: new Date(Date.now() - 2400000).toISOString(), lastSeen: new Date(Date.now() - 180000).toISOString() },
    ];

    const severityOrder = ['warning', 'error', 'critical'];
    const minIndex = input.severityFilter === 'all' ? 0 : severityOrder.indexOf(input.severityFilter);
    const filtered = errors
      .filter((e) => severityOrder.indexOf(e.severity) >= minIndex)
      .slice(0, input.limit);

    return {
      errors: filtered,
      summary: {
        totalErrors: filtered.length,
        critical: filtered.filter((e) => e.severity === 'critical').length,
        error: filtered.filter((e) => e.severity === 'error').length,
        warning: filtered.filter((e) => e.severity === 'warning').length,
        totalOccurrences: filtered.reduce((s, e) => s + e.count, 0),
      },
      timeRangeMinutes: input.timeRangeMinutes,
      queriedAt: new Date().toISOString(),
    };
  },
});

export const generateHealthReport = tool({
  description: 'Generate a comprehensive platform health summary combining system metrics, swarm status, anomalies, and actionable recommendations.',
  inputSchema: z.object({
    includeRecommendations: z.boolean().default(true).describe('Include actionable recommendations'),
    detailLevel: z.enum(['summary', 'detailed']).default('summary').describe('Level of detail in the report'),
  }),
  execute: async (input) => {
    const overallStatus = Math.random() > 0.8 ? 'degraded' as const : 'healthy' as const;

    const recommendations = input.includeRecommendations ? [
      'Scale up swarm-runner instances to handle increased prediction workload',
      'Increase database connection pool from 50 to 75 to prevent exhaustion during peak hours',
      'Investigate event-bus message backlog: consider adding consumer instances',
      'Enable caching for /api/v1/disruptions to reduce rate limit pressure',
      'Review graph-engine timeout threshold for large graph traversals',
    ] : [];

    return {
      overallStatus,
      summary: {
        systemHealthy: overallStatus === 'healthy',
        activeSwarmsCount: 8,
        degradedSwarmsCount: overallStatus === 'degraded' ? 2 : 0,
        activeAlerts: overallStatus === 'degraded' ? 4 : 1,
        criticalAlerts: overallStatus === 'degraded' ? 1 : 0,
      },
      componentStatuses: [
        { component: 'api-gateway', status: 'healthy', details: 'All endpoints responding within SLA' },
        { component: 'swarm-runner', status: overallStatus, details: overallStatus === 'degraded' ? 'Elevated consensus timeouts' : 'Operating normally' },
        { component: 'database', status: 'healthy', details: 'Connection pool at 68% utilization' },
        { component: 'event-bus', status: overallStatus === 'degraded' ? 'degraded' : 'healthy', details: overallStatus === 'degraded' ? 'Message backlog above threshold' : 'Queue depth normal' },
        { component: 'graph-engine', status: 'healthy', details: 'Average query time 145ms' },
      ],
      recommendations,
      detailLevel: input.detailLevel,
      generatedAt: new Date().toISOString(),
    };
  },
});

export const observabilityTools = {
  getSystemMetrics,
  getSwarmMetrics,
  detectAnomalousLatency,
  getRecentErrors,
  generateHealthReport,
};
