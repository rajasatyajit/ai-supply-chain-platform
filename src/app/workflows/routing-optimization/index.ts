import { runSwarmWorkflow } from '../swarm-execution';
import { v4 as uuidv4 } from 'uuid';
import type { SwarmResult } from '@/lib/swarm/types';

async function getRoutingConfig() {
  const { getRoutingSwarmConfig } = await import('@/lib/agents/routing/config');
  return getRoutingSwarmConfig();
}

/**
 * Routing Optimization Workflow
 *
 * Computes optimal logistics routes using the agent swarm.
 * The swarm considers current disruptions, congestion, cost, and risk.
 *
 * Flow:
 * 1. Accept origin, destination, and constraints
 * 2. Research agents gather current graph state
 * 3. Analysis agents compute routes using graph algorithms
 * 4. Verification agents validate route feasibility
 * 5. Critic agents challenge with alternatives
 * 6. Synthesis produces ranked recommendations
 */
export async function runRoutingOptimization(
  origin: string,
  destination: string,
  optimizeFor: 'time' | 'cost' | 'risk' | 'balanced' = 'balanced',
  alternatives: number = 3,
  correlationId?: string
): Promise<SwarmResult> {
  const cid = correlationId ?? uuidv4();

  const config = await getRoutingConfig();
  return runSwarmWorkflow(
    config,
    `Find optimal route from ${origin} to ${destination}, optimizing for ${optimizeFor}, with ${alternatives} alternatives`,
    { origin, destination, optimizeFor, alternatives },
    cid
  );
}
