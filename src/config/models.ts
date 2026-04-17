import type { AgentRole } from '@/lib/swarm/types';
import { getEnv } from './env';

export function getModelForRole(role: AgentRole): string {
  const env = getEnv();

  // High-reasoning roles use the default (more capable) model
  // Lower-stakes roles use the fast model to reduce cost/latency
  switch (role) {
    case 'coordinator':
    case 'analysis':
    case 'synthesis':
      return env.DEFAULT_MODEL;
    case 'research':
    case 'verification':
    case 'critic':
    case 'qa':
      return env.FAST_MODEL;
  }
}

export function getSwarmDefaults() {
  const env = getEnv();
  return {
    maxIterations: env.MAX_SWARM_ITERATIONS,
    qualityThreshold: env.QUALITY_THRESHOLD,
  };
}
