import { buildSwarmConfig } from '@/config/swarms';
import { z } from 'zod';
import {
  validateApiResponse,
  measureApiLatency,
  generateApiDocumentation,
  checkRateLimits,
  apiInterfaceTools,
} from './tools';

const ApiInterfaceOutput = z.object({
  endpoints: z.array(z.object({
    path: z.string(),
    method: z.string(),
    status: z.enum(['healthy', 'degraded', 'down']),
    latencyP50Ms: z.number(),
    latencyP99Ms: z.number(),
    schemaValid: z.boolean(),
    errorRate: z.number(),
  })),
  healthStatus: z.enum(['healthy', 'degraded', 'down']),
  latencyP50: z.number(),
  latencyP99: z.number(),
  schemaCompliance: z.number().min(0).max(1),
});

export function getApiInterfaceSwarmConfig() {
  return buildSwarmConfig(
    'api-interface',
    'API Interface',
    'Monitors API health, validates schema compliance, tracks latency, and ensures rate limit adherence across all supply chain endpoints.',
    ApiInterfaceOutput,
    {
      coordinator: 'Orchestrate API monitoring by delegating health checks, schema validation, latency measurement, and rate limit analysis to specialist agents.',
      research: 'Discover and catalog all active API endpoints. Collect response samples, error logs, and usage patterns for analysis.',
      analysis: 'Analyze API response times, error rates, and schema compliance. Identify performance trends and potential degradation patterns.',
      verification: 'Validate that API responses match declared schemas. Cross-check latency measurements and confirm rate limit calculations.',
      critic: 'Evaluate API health assessments for accuracy. Challenge overly optimistic health scores and flag unreported error patterns.',
      synthesis: 'Produce a unified API health report with endpoint statuses, aggregate metrics, and prioritized recommendations.',
      qa: 'Verify the final output conforms to ApiInterfaceOutput schema. Ensure latency values are non-negative and compliance scores are properly bounded.',
    },
    {
      research: { measureApiLatency, checkRateLimits },
      analysis: { validateApiResponse, measureApiLatency },
      verification: { validateApiResponse, checkRateLimits },
      synthesis: { generateApiDocumentation },
    },
    {
      maxIterations: 3,
      qualityThreshold: 0.8,
      consensusStrategy: 'majority',
    }
  );
}
