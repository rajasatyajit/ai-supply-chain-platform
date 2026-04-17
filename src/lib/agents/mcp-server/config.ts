import { buildSwarmConfig } from '@/config/swarms';
import { z } from 'zod';
import {
  listMcpTools,
  validateToolSchema,
  monitorToolUsage,
  checkToolHealth,
  mcpServerTools,
} from './tools';

const McpServerOutput = z.object({
  registeredTools: z.array(z.object({
    name: z.string(),
    description: z.string(),
    status: z.enum(['healthy', 'degraded', 'unavailable']),
    lastInvokedAt: z.string().datetime().optional(),
  })),
  toolHealth: z.object({
    totalTools: z.number(),
    healthyCount: z.number(),
    degradedCount: z.number(),
    unavailableCount: z.number(),
  }),
  usageStats: z.object({
    totalInvocations24h: z.number(),
    topTools: z.array(z.object({
      name: z.string(),
      invocations: z.number(),
    })),
    avgLatencyMs: z.number(),
  }),
  schemaValidation: z.object({
    totalValidated: z.number(),
    passCount: z.number(),
    failCount: z.number(),
    issues: z.array(z.object({
      toolName: z.string(),
      issue: z.string(),
    })),
  }),
});

export function getMcpServerSwarmConfig() {
  return buildSwarmConfig(
    'mcp-server',
    'MCP Server',
    'Maintains the MCP tool registry, validates tool schemas, and monitors tool usage and health across the platform.',
    McpServerOutput,
    {
      coordinator: 'Orchestrate MCP tool registry maintenance by delegating tool discovery, schema validation, usage monitoring, and health checks to specialist agents.',
      research: 'Discover all registered MCP tools, collect their schemas, and gather invocation logs and error reports.',
      analysis: 'Analyze tool usage patterns, identify underutilized or overloaded tools, and evaluate schema correctness against MCP specifications.',
      verification: 'Verify that tool schemas are valid and complete. Confirm health check results by running independent probes.',
      critic: 'Challenge tool health assessments. Identify tools with degraded performance that may be masking errors or returning stale data.',
      synthesis: 'Compile a unified MCP server status report with tool registry, health summary, usage statistics, and schema validation results.',
      qa: 'Verify the final output conforms to McpServerOutput schema. Ensure counts are consistent and all tool names are present in the registry.',
    },
    {
      research: { listMcpTools, monitorToolUsage },
      analysis: { monitorToolUsage, validateToolSchema },
      verification: { validateToolSchema, checkToolHealth },
      synthesis: { listMcpTools, checkToolHealth },
    },
    {
      maxIterations: 3,
      qualityThreshold: 0.8,
      consensusStrategy: 'majority',
    }
  );
}
