import { v4 as uuidv4 } from 'uuid';
import type { AgentRole, SwarmIteration, SwarmResult } from './types';

// ── Tool Call Trace ────────────────────────────────────────────────────────

export interface ToolCallTrace {
  id: string;
  traceId: string;          // swarmId:taskId
  agentRole: AgentRole | string;
  iteration: number;
  toolName: string;
  input: unknown;            // tool input params (truncated for storage)
  output?: unknown;          // tool output (truncated)
  error?: string;
  startTime: Date;
  endTime: Date;
  durationMs: number;
  status: 'ok' | 'error';
}

// ── Agent Execution Metric ─────────────────────────────────────────────────

export interface AgentExecutionMetric {
  role: string;
  iteration: number;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  confidence: number;
  stepCount: number;
  toolCalls: ToolCallTrace[];   // per-tool breakdown
}

// ── Swarm Metrics ──────────────────────────────────────────────────────────

export interface SwarmMetrics {
  swarmId: string;
  taskId: string;
  startTime: Date;
  endTime?: Date;
  iterationCount: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  agentExecutions: AgentExecutionMetric[];
  consensusScores: number[];
  qualityScore: number;
}

// ── Trace Span (now activated) ─────────────────────────────────────────────

export interface TraceSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  operation: string;
  startTime: Date;
  endTime?: Date;
  attributes: Record<string, string | number | boolean>;
  events: TraceEvent[];
  status: 'ok' | 'error';
}

export interface TraceEvent {
  name: string;
  timestamp: Date;
  attributes: Record<string, string | number | boolean>;
}

// ── Tool Call Collector ────────────────────────────────────────────────────
// Accumulates tool calls for the currently-executing agent.
// The swarm runner sets the active context before each agent runs.

export class ToolCallCollector {
  private calls: ToolCallTrace[] = [];
  private traceId: string = '';
  private agentRole: string = '';
  private iteration: number = 0;

  setContext(traceId: string, agentRole: string, iteration: number): void {
    this.traceId = traceId;
    this.agentRole = agentRole;
    this.iteration = iteration;
    this.calls = [];
  }

  record(trace: Omit<ToolCallTrace, 'id' | 'traceId' | 'agentRole' | 'iteration'>): void {
    this.calls.push({
      id: uuidv4(),
      traceId: this.traceId,
      agentRole: this.agentRole,
      iteration: this.iteration,
      ...trace,
    });
  }

  flush(): ToolCallTrace[] {
    const result = this.calls;
    this.calls = [];
    return result;
  }
}

// Global collector — one per process (agents run sequentially within a swarm)
export const toolCallCollector = new ToolCallCollector();

// ── Observability Singleton ────────────────────────────────────────────────

class SwarmObservability {
  private metrics: Map<string, SwarmMetrics> = new Map();
  private traces: Map<string, TraceSpan[]> = new Map();
  private toolCallStore: Map<string, ToolCallTrace[]> = new Map();  // traceId -> calls
  private logs: Array<{
    timestamp: Date;
    level: 'debug' | 'info' | 'warn' | 'error';
    swarmId: string;
    message: string;
    data?: unknown;
  }> = [];

  startSwarmExecution(swarmId: string, taskId: string): SwarmMetrics {
    const metrics: SwarmMetrics = {
      swarmId,
      taskId,
      startTime: new Date(),
      iterationCount: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      agentExecutions: [],
      consensusScores: [],
      qualityScore: 0,
    };
    const key = `${swarmId}:${taskId}`;
    this.metrics.set(key, metrics);
    this.toolCallStore.set(key, []);

    // Create root trace span
    const rootSpan: TraceSpan = {
      traceId: key,
      spanId: uuidv4(),
      operation: `swarm:${swarmId}`,
      startTime: new Date(),
      attributes: { swarmId, taskId },
      events: [{ name: 'swarm.started', timestamp: new Date(), attributes: {} }],
      status: 'ok',
    };
    this.traces.set(key, [rootSpan]);

    this.log('info', swarmId, `Swarm execution started for task ${taskId}`);
    return metrics;
  }

  recordIteration(swarmId: string, taskId: string, iteration: SwarmIteration): void {
    const key = `${swarmId}:${taskId}`;
    const metrics = this.metrics.get(key);
    if (!metrics) return;

    metrics.iterationCount++;
    metrics.consensusScores.push(iteration.consensusScore);

    for (const result of iteration.agentResults) {
      metrics.totalInputTokens += result.tokensUsed.input;
      metrics.totalOutputTokens += result.tokensUsed.output;

      // Collect tool calls that were recorded for this agent
      const agentTraceKey = `${key}:${iteration.iteration}:${result.role}`;
      const agentToolCalls = this.pendingToolCalls.get(agentTraceKey) ?? [];
      this.pendingToolCalls.delete(agentTraceKey);

      // Store all tool calls under the swarm trace
      const store = this.toolCallStore.get(key);
      if (store) store.push(...agentToolCalls);

      metrics.agentExecutions.push({
        role: result.role,
        iteration: iteration.iteration,
        durationMs: result.durationMs,
        inputTokens: result.tokensUsed.input,
        outputTokens: result.tokensUsed.output,
        confidence: result.confidence,
        stepCount: agentToolCalls.length || 1,
        toolCalls: agentToolCalls,
      });

      // Create trace span per agent
      const spans = this.traces.get(key);
      if (spans) {
        const rootSpan = spans[0];
        spans.push({
          traceId: key,
          spanId: uuidv4(),
          parentSpanId: rootSpan.spanId,
          operation: `agent:${result.role}`,
          startTime: new Date(Date.now() - result.durationMs),
          endTime: new Date(),
          attributes: {
            role: result.role,
            iteration: iteration.iteration,
            confidence: result.confidence,
            inputTokens: result.tokensUsed.input,
            outputTokens: result.tokensUsed.output,
            toolCallCount: agentToolCalls.length,
          },
          events: agentToolCalls.map(tc => ({
            name: `tool:${tc.toolName}`,
            timestamp: tc.startTime,
            attributes: {
              durationMs: tc.durationMs,
              status: tc.status,
              ...(tc.error ? { error: tc.error } : {}),
            },
          })),
          status: result.confidence > 0 ? 'ok' : 'error',
        });
      }

      // Log tool calls
      if (agentToolCalls.length > 0) {
        const summary = agentToolCalls.map(tc =>
          `${tc.toolName}(${tc.durationMs}ms, ${tc.status})`
        ).join(', ');
        this.log('debug', swarmId,
          `[${result.role}] iter=${iteration.iteration} tools: ${summary}`
        );
      }
    }

    this.log('info', swarmId,
      `Iteration ${iteration.iteration}: consensus=${iteration.consensusScore.toFixed(3)}, reached=${iteration.consensusReached}`
    );
  }

  completeSwarmExecution(swarmId: string, taskId: string, result: SwarmResult): void {
    const key = `${swarmId}:${taskId}`;
    const metrics = this.metrics.get(key);
    if (!metrics) return;

    metrics.endTime = new Date();
    metrics.qualityScore = result.qualityScore;

    // Close root trace span
    const spans = this.traces.get(key);
    if (spans && spans[0]) {
      spans[0].endTime = new Date();
      spans[0].events.push({
        name: 'swarm.completed',
        timestamp: new Date(),
        attributes: {
          qualityScore: result.qualityScore,
          iterations: result.iterations.length,
          totalTokens: metrics.totalInputTokens + metrics.totalOutputTokens,
        },
      });
    }

    const toolCalls = this.toolCallStore.get(key) ?? [];
    const toolBreakdown = new Map<string, { count: number; totalMs: number; errors: number }>();
    for (const tc of toolCalls) {
      const entry = toolBreakdown.get(tc.toolName) ?? { count: 0, totalMs: 0, errors: 0 };
      entry.count++;
      entry.totalMs += tc.durationMs;
      if (tc.status === 'error') entry.errors++;
      toolBreakdown.set(tc.toolName, entry);
    }

    const toolSummary = Array.from(toolBreakdown.entries())
      .map(([name, s]) => `${name}:${s.count}x/${s.totalMs}ms${s.errors ? `/${s.errors}err` : ''}`)
      .join(', ');

    this.log('info', swarmId,
      `Swarm completed: quality=${result.qualityScore.toFixed(3)}, iterations=${result.iterations.length}, ` +
      `tokens=${metrics.totalInputTokens + metrics.totalOutputTokens}, ` +
      `toolCalls=${toolCalls.length}${toolSummary ? ` [${toolSummary}]` : ''}`
    );
  }

  // ── Pending tool calls (buffered between agent execution and iteration recording) ──

  private pendingToolCalls: Map<string, ToolCallTrace[]> = new Map();

  /** Called by the swarm runner after each agent completes, before recordIteration. */
  stashAgentToolCalls(swarmId: string, taskId: string, iteration: number, role: string, calls: ToolCallTrace[]): void {
    const agentKey = `${swarmId}:${taskId}:${iteration}:${role}`;
    this.pendingToolCalls.set(agentKey, calls);
  }

  // ── Query methods ────────────────────────────────────────────────────────

  getMetrics(swarmId: string, taskId: string): SwarmMetrics | undefined {
    return this.metrics.get(`${swarmId}:${taskId}`);
  }

  getAllMetrics(): SwarmMetrics[] {
    return Array.from(this.metrics.values());
  }

  getTraceSpans(swarmId: string, taskId: string): TraceSpan[] {
    return this.traces.get(`${swarmId}:${taskId}`) ?? [];
  }

  getToolCalls(swarmId: string, taskId: string): ToolCallTrace[] {
    return this.toolCallStore.get(`${swarmId}:${taskId}`) ?? [];
  }

  /** Get tool calls filtered by agent role. */
  getToolCallsByAgent(swarmId: string, taskId: string, role: string): ToolCallTrace[] {
    return this.getToolCalls(swarmId, taskId).filter(tc => tc.agentRole === role);
  }

  /** Get aggregated tool stats for a swarm execution. */
  getToolStats(swarmId: string, taskId: string): Array<{
    toolName: string;
    callCount: number;
    totalDurationMs: number;
    avgDurationMs: number;
    errorCount: number;
    calledBy: string[];
  }> {
    const calls = this.getToolCalls(swarmId, taskId);
    const grouped = new Map<string, { count: number; totalMs: number; errors: number; roles: Set<string> }>();
    for (const tc of calls) {
      const entry = grouped.get(tc.toolName) ?? { count: 0, totalMs: 0, errors: 0, roles: new Set() };
      entry.count++;
      entry.totalMs += tc.durationMs;
      if (tc.status === 'error') entry.errors++;
      entry.roles.add(String(tc.agentRole));
      grouped.set(tc.toolName, entry);
    }
    return Array.from(grouped.entries()).map(([toolName, s]) => ({
      toolName,
      callCount: s.count,
      totalDurationMs: s.totalMs,
      avgDurationMs: Math.round(s.totalMs / s.count),
      errorCount: s.errors,
      calledBy: Array.from(s.roles),
    }));
  }

  getRecentLogs(limit: number = 100): typeof this.logs {
    return this.logs.slice(-limit);
  }

  getSwarmLogs(swarmId: string, limit: number = 50): typeof this.logs {
    return this.logs.filter(l => l.swarmId === swarmId).slice(-limit);
  }

  private log(level: 'debug' | 'info' | 'warn' | 'error', swarmId: string, message: string, data?: unknown): void {
    this.logs.push({ timestamp: new Date(), level, swarmId, message, data });
    if (this.logs.length > 10000) {
      this.logs = this.logs.slice(-5000);
    }
  }
}

export const swarmObservability = new SwarmObservability();
