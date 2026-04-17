import type { SwarmConfig } from '@/lib/swarm/types';
import { AGENT_ROLES } from '@/lib/swarm/types';
import { getModelForRole } from './models';
import { getSwarmDefaults } from './models';
import { z } from 'zod';

// Base swarm config builder - each swarm customizes from this
export function buildSwarmConfig(
  id: string,
  name: string,
  description: string,
  outputSchema: z.ZodSchema,
  agentInstructions: Partial<Record<string, string>>,
  agentTools: Partial<Record<string, Record<string, unknown>>>,
  overrides?: Partial<Pick<SwarmConfig, 'maxIterations' | 'qualityThreshold' | 'consensusStrategy'>>
): SwarmConfig {
  const defaults = getSwarmDefaults();

  const agents = AGENT_ROLES.map(role => ({
    role,
    instructions: agentInstructions[role] ?? `Perform your ${role} duties for the ${name} swarm.`,
    model: getModelForRole(role),
    tools: agentTools[role] ?? {},
    maxSteps: role === 'research' ? 20 : 15,
  }));

  return {
    id,
    name,
    description,
    agents,
    outputSchema,
    maxIterations: overrides?.maxIterations ?? defaults.maxIterations,
    qualityThreshold: overrides?.qualityThreshold ?? defaults.qualityThreshold,
    consensusStrategy: overrides?.consensusStrategy ?? 'weighted-vote',
  };
}

// Swarm registry
export const SWARM_IDS = {
  DATA_COLLECTION: 'data-collection',
  DATA_TRUST: 'data-trust',
  LOGISTICS_GRAPH: 'logistics-graph',
  ROUTING: 'routing-optimization',
  DISRUPTION: 'disruption-detection',
  PREDICTION: 'predictive-intelligence',
  VISUALIZATION: 'visualization',
  API_INTERFACE: 'api-interface',
  MCP_SERVER: 'mcp-server',
  OBSERVABILITY: 'observability',
} as const;

export type SwarmId = typeof SWARM_IDS[keyof typeof SWARM_IDS];
