import { buildSwarmConfig } from '@/config/swarms';
import { z } from 'zod';
import {
  getSystemMetrics,
  getSwarmMetrics,
  detectAnomalousLatency,
  getRecentErrors,
  generateHealthReport,
  observabilityTools,
} from './tools';

const ObservabilityOutput = z.object({
  systemHealth: z.object({
    status: z.enum(['healthy', 'degraded', 'critical']),
    cpuPercent: z.number(),
    memoryPercent: z.number(),
    requestsPerMinute: z.number(),
    errorRate: z.number(),
    uptime: z.string(),
  }),
  swarmHealth: z.array(z.object({
    swarmId: z.string(),
    status: z.enum(['healthy', 'degraded', 'critical', 'idle']),
    avgIterationMs: z.number(),
    successRate: z.number(),
    lastExecutedAt: z.string().datetime().optional(),
  })),
  alerts: z.array(z.object({
    severity: z.enum(['info', 'warning', 'critical']),
    source: z.string(),
    message: z.string(),
    timestamp: z.string().datetime(),
  })),
  recommendations: z.array(z.string()),
});

export function getObservabilitySwarmConfig() {
  return buildSwarmConfig(
    'observability',
    'Observability',
    'Monitors the entire supply chain intelligence platform health including system resources, swarm execution, latency anomalies, and error aggregation.',
    ObservabilityOutput,
    {
      coordinator: 'Orchestrate platform health monitoring by delegating system metrics collection, swarm monitoring, anomaly detection, and error aggregation to specialist agents.',
      research: 'Collect system metrics, swarm execution logs, error reports, and latency measurements from all platform components.',
      analysis: 'Analyze collected metrics to identify performance trends, resource bottlenecks, anomalous latency patterns, and error rate spikes.',
      verification: 'Cross-validate health assessments by comparing multiple metric sources. Confirm that detected anomalies are genuine and not measurement artifacts.',
      critic: 'Challenge health status assessments. Identify metrics that may be masking underlying issues and flag early warning signs of degradation.',
      synthesis: 'Compile all health data into a unified observability report with system status, swarm health, active alerts, and prioritized recommendations.',
      qa: 'Verify the final output conforms to ObservabilityOutput schema. Ensure all swarm IDs are valid, metric values are in expected ranges, and alerts are properly prioritized.',
    },
    {
      research: { getSystemMetrics, getSwarmMetrics, getRecentErrors },
      analysis: { detectAnomalousLatency, getSwarmMetrics },
      verification: { getSystemMetrics, getRecentErrors },
      synthesis: { generateHealthReport },
    },
    {
      maxIterations: 3,
      qualityThreshold: 0.8,
      consensusStrategy: 'majority',
    }
  );
}
