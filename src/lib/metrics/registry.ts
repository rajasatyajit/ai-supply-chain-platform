/**
 * Prometheus metrics registry.
 * Singleton — safe to import from any module.
 */

import { Registry, Counter, Gauge, Histogram } from 'prom-client';

export const metricsRegistry = new Registry();

// ── Discovery ───────────────────────────────────────────────────────────────

export const discoveryEntitiesTotal = new Counter({
  name: 'discovery_entities_total',
  help: 'Total entities discovered',
  labelNames: ['class', 'source', 'region'] as const,
  registers: [metricsRegistry],
});

export const discoveryDuplicatesRejected = new Counter({
  name: 'discovery_duplicates_rejected_total',
  help: 'Duplicate entities rejected during discovery',
  labelNames: ['reason'] as const, // canonical | fuzzy
  registers: [metricsRegistry],
});

export const discoveryBackoffEvents = new Counter({
  name: 'discovery_backoff_events_total',
  help: 'Times discovery was skipped due to peak traffic',
  registers: [metricsRegistry],
});

export const discoveryRunDuration = new Histogram({
  name: 'discovery_run_duration_seconds',
  help: 'Duration of discovery runs',
  buckets: [1, 5, 10, 30, 60, 120, 300],
  registers: [metricsRegistry],
});

export const discoveryQueueDepth = new Gauge({
  name: 'discovery_queue_depth',
  help: 'Current depth of the discovery write queue',
  registers: [metricsRegistry],
});

export const discoveryWorkerActive = new Gauge({
  name: 'discovery_worker_active',
  help: 'Whether a discovery worker is currently running (1=yes, 0=no)',
  registers: [metricsRegistry],
});

// ── Graph totals ────────────────────────────────────────────────────────────

export const facilityNodesTotal = new Gauge({
  name: 'facility_nodes_total',
  help: 'Total facility nodes in the graph',
  labelNames: ['type'] as const,
  registers: [metricsRegistry],
});

export const logisticsEdgesTotal = new Gauge({
  name: 'logistics_edges_total',
  help: 'Total logistics edges in the graph',
  labelNames: ['mode'] as const,
  registers: [metricsRegistry],
});

// ── HTTP requests ──────────────────────────────────────────────────────────

export const httpRequestsTotal = new Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests by route and status',
  labelNames: ['route', 'method', 'status'] as const,
  registers: [metricsRegistry],
});

export const httpRequestDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['route', 'method'] as const,
  buckets: [0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metricsRegistry],
});

// ── Graph analytics ────────────────────────────────────────────────────────

export const graphAnalyticsComputeTime = new Histogram({
  name: 'graph_analytics_compute_seconds',
  help: 'Time to compute graph analytics algorithms',
  labelNames: ['algorithm'] as const,
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 5, 10, 30],
  registers: [metricsRegistry],
});

export const graphQueryTotal = new Counter({
  name: 'graph_query_total',
  help: 'Total graph API queries',
  labelNames: ['type'] as const, // viewport, analytics, route
  registers: [metricsRegistry],
});

// ── Route planner ──────────────────────────────────────────────────────────

export const routePlannerDuration = new Histogram({
  name: 'route_planner_duration_seconds',
  help: 'Time to compute route plans',
  labelNames: ['optimize_for'] as const,
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [metricsRegistry],
});

export const routePlannerTotal = new Counter({
  name: 'route_planner_requests_total',
  help: 'Total route planner requests',
  labelNames: ['optimize_for', 'status'] as const, // status: success | error
  registers: [metricsRegistry],
});

// ── Vessel tracking ────────────────────────────────────────────────────────

export const vesselTrackingConnections = new Gauge({
  name: 'vessel_tracking_active_connections',
  help: 'Active SSE connections for vessel tracking',
  registers: [metricsRegistry],
});

export const vesselTrackingCount = new Gauge({
  name: 'vessel_tracking_simulated_vessels',
  help: 'Number of simulated vessels currently active',
  registers: [metricsRegistry],
});

// ── Swarm / Agent / Tool ───────────────────────────────────────────────────

export const swarmExecutionDuration = new Histogram({
  name: 'swarm_execution_duration_seconds',
  help: 'Total swarm execution duration',
  labelNames: ['swarm_id', 'status'] as const,
  buckets: [1, 5, 10, 30, 60, 120, 300, 600],
  registers: [metricsRegistry],
});

export const swarmIterationsTotal = new Counter({
  name: 'swarm_iterations_total',
  help: 'Total swarm iterations executed',
  labelNames: ['swarm_id'] as const,
  registers: [metricsRegistry],
});

export const agentExecutionDuration = new Histogram({
  name: 'agent_execution_duration_seconds',
  help: 'Per-agent execution duration within a swarm',
  labelNames: ['swarm_id', 'agent_role'] as const,
  buckets: [0.5, 1, 2, 5, 10, 30, 60, 120],
  registers: [metricsRegistry],
});

export const agentConfidence = new Histogram({
  name: 'agent_confidence',
  help: 'Agent confidence scores',
  labelNames: ['swarm_id', 'agent_role'] as const,
  buckets: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0],
  registers: [metricsRegistry],
});

export const agentTokensTotal = new Counter({
  name: 'agent_tokens_total',
  help: 'Tokens consumed by agents',
  labelNames: ['swarm_id', 'agent_role', 'direction'] as const, // direction: input | output
  registers: [metricsRegistry],
});

export const toolCallDuration = new Histogram({
  name: 'tool_call_duration_seconds',
  help: 'Tool call execution duration',
  labelNames: ['swarm_id', 'agent_role', 'tool_name'] as const,
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10, 30],
  registers: [metricsRegistry],
});

export const toolCallTotal = new Counter({
  name: 'tool_call_total',
  help: 'Total tool calls by name and status',
  labelNames: ['swarm_id', 'agent_role', 'tool_name', 'status'] as const,
  registers: [metricsRegistry],
});

export const swarmConsensusScore = new Gauge({
  name: 'swarm_consensus_score',
  help: 'Latest consensus score for active swarms',
  labelNames: ['swarm_id'] as const,
  registers: [metricsRegistry],
});
