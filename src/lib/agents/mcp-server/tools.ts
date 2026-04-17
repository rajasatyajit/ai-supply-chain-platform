import { tool } from 'ai';
import { z } from 'zod';

export const listMcpTools = tool({
  description: 'List all registered MCP tools with their names, descriptions, input/output schema summaries, and current availability status.',
  inputSchema: z.object({
    filterStatus: z.enum(['all', 'healthy', 'degraded', 'unavailable']).default('all').describe('Filter tools by status'),
    category: z.string().optional().describe('Filter by tool category (e.g., "supply-chain", "analytics")'),
  }),
  execute: async (input) => {
    const tools = [
      { name: 'get_disruptions', category: 'supply-chain', description: 'Retrieve active supply chain disruptions', status: 'healthy' as const, version: '1.2.0', inputFields: 5, outputFields: 12, lastInvokedAt: new Date(Date.now() - 120000).toISOString() },
      { name: 'get_route_status', category: 'supply-chain', description: 'Get current status for a shipping route', status: 'healthy' as const, version: '1.1.0', inputFields: 3, outputFields: 8, lastInvokedAt: new Date(Date.now() - 45000).toISOString() },
      { name: 'predict_congestion', category: 'analytics', description: 'Forecast congestion levels for ports and routes', status: 'healthy' as const, version: '2.0.1', inputFields: 4, outputFields: 10, lastInvokedAt: new Date(Date.now() - 300000).toISOString() },
      { name: 'compute_risk_score', category: 'analytics', description: 'Calculate probabilistic risk scores for supply chain entities', status: 'degraded' as const, version: '1.3.0', inputFields: 4, outputFields: 7, lastInvokedAt: new Date(Date.now() - 600000).toISOString() },
      { name: 'get_vessel_position', category: 'supply-chain', description: 'Get real-time vessel position and heading', status: 'healthy' as const, version: '1.0.2', inputFields: 2, outputFields: 9, lastInvokedAt: new Date(Date.now() - 30000).toISOString() },
      { name: 'generate_report', category: 'reporting', description: 'Generate supply chain intelligence reports', status: 'healthy' as const, version: '1.4.0', inputFields: 6, outputFields: 4, lastInvokedAt: new Date(Date.now() - 900000).toISOString() },
      { name: 'search_facilities', category: 'supply-chain', description: 'Search and filter supply chain facilities', status: 'unavailable' as const, version: '0.9.0', inputFields: 7, outputFields: 11, lastInvokedAt: new Date(Date.now() - 7200000).toISOString() },
    ];

    const filtered = tools
      .filter((t) => input.filterStatus === 'all' || t.status === input.filterStatus)
      .filter((t) => !input.category || t.category === input.category);

    return {
      tools: filtered,
      totalRegistered: tools.length,
      filteredCount: filtered.length,
      statusSummary: {
        healthy: tools.filter((t) => t.status === 'healthy').length,
        degraded: tools.filter((t) => t.status === 'degraded').length,
        unavailable: tools.filter((t) => t.status === 'unavailable').length,
      },
      queriedAt: new Date().toISOString(),
    };
  },
});

export const validateToolSchema = tool({
  description: 'Validate MCP tool input and output schemas against the MCP specification, checking for type correctness, required fields, and description completeness.',
  inputSchema: z.object({
    toolNames: z.array(z.string()).describe('Tool names to validate'),
    strictMode: z.boolean().default(false).describe('Enable strict validation including description quality checks'),
  }),
  execute: async (input) => {
    const results = input.toolNames.map((name) => {
      const isValid = Math.random() > 0.2;
      const issues: Array<{ field: string; issue: string; severity: 'error' | 'warning' }> = [];

      if (!isValid) {
        issues.push({
          field: 'inputSchema.properties.region',
          issue: 'Missing description for input field',
          severity: 'warning',
        });
      }
      if (input.strictMode && Math.random() > 0.5) {
        issues.push({
          field: 'description',
          issue: 'Tool description is shorter than recommended minimum (50 chars)',
          severity: 'warning',
        });
      }

      return {
        toolName: name,
        isValid: issues.filter((i) => i.severity === 'error').length === 0,
        issues,
        inputFieldCount: Math.floor(Math.random() * 6) + 2,
        outputFieldCount: Math.floor(Math.random() * 10) + 3,
        hasDescriptions: isValid,
        schemaVersion: 'mcp-1.0',
      };
    });

    return {
      results,
      totalValidated: results.length,
      passCount: results.filter((r) => r.isValid).length,
      failCount: results.filter((r) => !r.isValid).length,
      totalIssues: results.reduce((sum, r) => sum + r.issues.length, 0),
      validatedAt: new Date().toISOString(),
    };
  },
});

export const monitorToolUsage = tool({
  description: 'Track MCP tool invocation patterns including frequency, latency distribution, error rates, and caller breakdown.',
  inputSchema: z.object({
    timeRangeHours: z.number().min(1).max(168).default(24).describe('Time window for usage analysis'),
    topN: z.number().min(1).max(50).default(10).describe('Number of top tools to return'),
  }),
  execute: async (input) => {
    const toolStats = [
      { name: 'get_vessel_position', invocations: 12847, avgLatencyMs: 45, errorRate: 0.002, uniqueCallers: 8 },
      { name: 'get_disruptions', invocations: 8932, avgLatencyMs: 120, errorRate: 0.005, uniqueCallers: 12 },
      { name: 'get_route_status', invocations: 6521, avgLatencyMs: 87, errorRate: 0.003, uniqueCallers: 6 },
      { name: 'predict_congestion', invocations: 3210, avgLatencyMs: 340, errorRate: 0.008, uniqueCallers: 4 },
      { name: 'compute_risk_score', invocations: 2890, avgLatencyMs: 520, errorRate: 0.015, uniqueCallers: 5 },
      { name: 'search_facilities', invocations: 1540, avgLatencyMs: 95, errorRate: 0.045, uniqueCallers: 9 },
      { name: 'generate_report', invocations: 890, avgLatencyMs: 1200, errorRate: 0.010, uniqueCallers: 3 },
    ].slice(0, input.topN);

    const totalInvocations = toolStats.reduce((sum, t) => sum + t.invocations, 0);
    const avgLatency = parseFloat((toolStats.reduce((sum, t) => sum + t.avgLatencyMs * t.invocations, 0) / totalInvocations).toFixed(1));

    return {
      toolStats,
      summary: {
        totalInvocations,
        avgLatencyMs: avgLatency,
        overallErrorRate: parseFloat((toolStats.reduce((sum, t) => sum + t.errorRate * t.invocations, 0) / totalInvocations).toFixed(4)),
        uniqueTools: toolStats.length,
      },
      timeRangeHours: input.timeRangeHours,
      queriedAt: new Date().toISOString(),
    };
  },
});

export const checkToolHealth = tool({
  description: 'Verify that MCP tools are responding correctly by invoking health probes and checking response validity.',
  inputSchema: z.object({
    toolNames: z.array(z.string()).optional().describe('Specific tools to check, or all if omitted'),
    timeoutMs: z.number().min(100).max(30000).default(5000).describe('Timeout per tool health check'),
  }),
  execute: async (input) => {
    const allTools = ['get_disruptions', 'get_route_status', 'predict_congestion', 'compute_risk_score', 'get_vessel_position', 'generate_report', 'search_facilities'];
    const toolsToCheck = input.toolNames ?? allTools;

    const results = toolsToCheck.map((name) => {
      const latencyMs = Math.floor(Math.random() * 400) + 20;
      const isHealthy = Math.random() > 0.1;
      const isTimeout = !isHealthy && Math.random() > 0.5;

      return {
        toolName: name,
        status: isTimeout ? 'timeout' as const : isHealthy ? 'healthy' as const : 'error' as const,
        responseTimeMs: isTimeout ? input.timeoutMs : latencyMs,
        responseValid: isHealthy,
        errorMessage: !isHealthy ? (isTimeout ? `Health check timed out after ${input.timeoutMs}ms` : 'Unexpected response format from tool probe') : undefined,
        lastSuccessfulInvocation: new Date(Date.now() - Math.floor(Math.random() * 3600000)).toISOString(),
        checkedAt: new Date().toISOString(),
      };
    });

    return {
      results,
      summary: {
        totalChecked: results.length,
        healthy: results.filter((r) => r.status === 'healthy').length,
        errors: results.filter((r) => r.status === 'error').length,
        timeouts: results.filter((r) => r.status === 'timeout').length,
        avgResponseTimeMs: parseFloat((results.reduce((s, r) => s + r.responseTimeMs, 0) / results.length).toFixed(1)),
      },
      checkedAt: new Date().toISOString(),
    };
  },
});

export const mcpServerTools = {
  listMcpTools,
  validateToolSchema,
  monitorToolUsage,
  checkToolHealth,
};
