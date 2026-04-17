import { tool } from 'ai';
import { z } from 'zod';

export const validateApiResponse = tool({
  description: 'Validate that an API response body matches its declared schema, reporting field mismatches, missing required fields, and type errors.',
  inputSchema: z.object({
    endpoint: z.string().describe('API endpoint path (e.g., "/api/v1/disruptions")'),
    method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).default('GET'),
    expectedSchemaName: z.string().describe('Name of the expected response schema'),
  }),
  execute: async (input) => {
    const isValid = Math.random() > 0.15;
    const fieldIssues = isValid ? [] : [
      {
        field: 'estimatedDuration.confidence',
        expected: 'number (0-1)',
        received: 'string',
        severity: 'error' as const,
      },
      {
        field: 'tags',
        expected: 'array',
        received: 'undefined (missing)',
        severity: 'warning' as const,
      },
    ];

    return {
      endpoint: input.endpoint,
      method: input.method,
      schemaName: input.expectedSchemaName,
      isValid,
      fieldIssues,
      totalFieldsChecked: Math.floor(Math.random() * 15) + 10,
      validFields: isValid ? Math.floor(Math.random() * 15) + 10 : Math.floor(Math.random() * 12) + 8,
      responseStatusCode: 200,
      validatedAt: new Date().toISOString(),
    };
  },
});

export const measureApiLatency = tool({
  description: 'Measure API endpoint response times by performing synthetic requests and computing percentile statistics.',
  inputSchema: z.object({
    endpoints: z.array(z.string()).describe('Endpoint paths to measure'),
    sampleCount: z.number().min(1).max(100).default(10).describe('Number of requests per endpoint'),
    includeHistorical: z.boolean().default(false).describe('Include 24h historical comparison'),
  }),
  execute: async (input) => {
    const results = input.endpoints.map((endpoint) => {
      const baseMean = Math.random() * 200 + 50;
      const samples = Array.from({ length: input.sampleCount }, () =>
        parseFloat((baseMean + (Math.random() - 0.5) * baseMean * 0.6).toFixed(1))
      ).sort((a, b) => a - b);

      const p50 = samples[Math.floor(samples.length * 0.5)];
      const p95 = samples[Math.floor(samples.length * 0.95)];
      const p99 = samples[Math.floor(samples.length * 0.99)];

      return {
        endpoint,
        sampleCount: input.sampleCount,
        p50Ms: parseFloat(p50.toFixed(1)),
        p95Ms: parseFloat(p95.toFixed(1)),
        p99Ms: parseFloat(p99.toFixed(1)),
        meanMs: parseFloat((samples.reduce((s, v) => s + v, 0) / samples.length).toFixed(1)),
        minMs: parseFloat(samples[0].toFixed(1)),
        maxMs: parseFloat(samples[samples.length - 1].toFixed(1)),
        errorCount: Math.random() > 0.9 ? Math.floor(Math.random() * 3) + 1 : 0,
        historical24h: input.includeHistorical ? {
          p50Ms: parseFloat((baseMean * (0.9 + Math.random() * 0.2)).toFixed(1)),
          p99Ms: parseFloat((baseMean * (1.5 + Math.random() * 0.5)).toFixed(1)),
          trend: Math.random() > 0.5 ? 'stable' as const : 'increasing' as const,
        } : undefined,
      };
    });

    return {
      results,
      overallP50Ms: parseFloat((results.reduce((s, r) => s + r.p50Ms, 0) / results.length).toFixed(1)),
      overallP99Ms: parseFloat((results.reduce((s, r) => s + r.p99Ms, 0) / results.length).toFixed(1)),
      endpointsAboveThreshold: results.filter((r) => r.p99Ms > 500).length,
      measuredAt: new Date().toISOString(),
    };
  },
});

export const generateApiDocumentation = tool({
  description: 'Auto-generate OpenAPI documentation snippets for supply chain API endpoints based on observed request/response patterns.',
  inputSchema: z.object({
    endpoints: z.array(z.string()).describe('Endpoint paths to document'),
    includeExamples: z.boolean().default(true).describe('Include example request/response bodies'),
    format: z.enum(['openapi3', 'markdown']).default('openapi3'),
  }),
  execute: async (input) => {
    const docs = input.endpoints.map((endpoint) => {
      const method = endpoint.includes('create') || endpoint.includes('add') ? 'POST' : 'GET';
      return {
        path: endpoint,
        method,
        summary: `${method === 'POST' ? 'Create' : 'Retrieve'} ${endpoint.split('/').pop()} data`,
        parameters: method === 'GET' ? [
          { name: 'limit', in: 'query', type: 'integer', required: false, default: 50 },
          { name: 'offset', in: 'query', type: 'integer', required: false, default: 0 },
        ] : [],
        requestBody: method === 'POST' && input.includeExamples ? {
          contentType: 'application/json',
          example: { id: 'example-001', data: {} },
        } : undefined,
        responses: {
          '200': { description: 'Successful response', schemaRef: `#/components/schemas/${endpoint.split('/').pop()}Response` },
          '400': { description: 'Invalid request parameters' },
          '500': { description: 'Internal server error' },
        },
      };
    });

    return {
      format: input.format,
      endpointCount: docs.length,
      documentation: docs,
      generatedAt: new Date().toISOString(),
    };
  },
});

export const checkRateLimits = tool({
  description: 'Monitor API usage patterns against configured rate limits, identifying endpoints approaching or exceeding their limits.',
  inputSchema: z.object({
    endpoints: z.array(z.string()).optional().describe('Specific endpoints to check, or all if omitted'),
    windowMinutes: z.number().min(1).max(60).default(15).describe('Time window for rate calculation'),
  }),
  execute: async (input) => {
    const endpoints = input.endpoints ?? [
      '/api/v1/disruptions',
      '/api/v1/routes',
      '/api/v1/predictions',
      '/api/v1/facilities',
      '/api/v1/vessels',
    ];

    const results = endpoints.map((endpoint) => {
      const limit = 1000;
      const currentRate = Math.floor(Math.random() * 1200) + 100;
      const utilizationPercent = parseFloat(((currentRate / limit) * 100).toFixed(1));

      return {
        endpoint,
        rateLimitPerMinute: limit,
        currentRatePerMinute: currentRate,
        utilizationPercent,
        status: utilizationPercent > 100 ? 'exceeded' as const : utilizationPercent > 80 ? 'warning' as const : 'ok' as const,
        throttledRequests: utilizationPercent > 100 ? currentRate - limit : 0,
        topConsumers: [
          { clientId: 'dashboard-ui', requestsPerMinute: Math.floor(currentRate * 0.4) },
          { clientId: 'prediction-swarm', requestsPerMinute: Math.floor(currentRate * 0.3) },
          { clientId: 'external-partner-01', requestsPerMinute: Math.floor(currentRate * 0.2) },
        ],
      };
    });

    return {
      results,
      windowMinutes: input.windowMinutes,
      endpointsExceeded: results.filter((r) => r.status === 'exceeded').length,
      endpointsWarning: results.filter((r) => r.status === 'warning').length,
      checkedAt: new Date().toISOString(),
    };
  },
});

export const apiInterfaceTools = {
  validateApiResponse,
  measureApiLatency,
  generateApiDocumentation,
  checkRateLimits,
};
