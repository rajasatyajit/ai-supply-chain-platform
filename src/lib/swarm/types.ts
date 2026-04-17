import { z } from 'zod';

export type AgentRole =
  | 'coordinator'
  | 'research'
  | 'analysis'
  | 'verification'
  | 'critic'
  | 'synthesis'
  | 'qa';

export const AGENT_ROLES: AgentRole[] = [
  'coordinator',
  'research',
  'analysis',
  'verification',
  'critic',
  'synthesis',
  'qa',
];

export type ConsensusStrategy = 'weighted-vote' | 'unanimous' | 'majority';

export interface AgentConfig {
  role: AgentRole;
  instructions: string;
  model: string;
  tools: Record<string, unknown>;
  maxSteps?: number;
}

export interface SwarmConfig {
  id: string;
  name: string;
  description: string;
  agents: AgentConfig[];
  outputSchema: z.ZodSchema;
  maxIterations: number;
  qualityThreshold: number;
  consensusStrategy: ConsensusStrategy;
}

export interface AgentResult {
  role: AgentRole;
  output: unknown;
  confidence: number;
  reasoning: string;
  tokensUsed: { input: number; output: number };
  durationMs: number;
}

export interface DebateEntry {
  agentRole: AgentRole;
  position: string;
  evidence: string[];
  confidence: number;
  timestamp: Date;
}

export interface ConsensusOutcome {
  consensusReached: boolean;
  consensusScore: number;
  agreements: string[];
  disagreements: string[];
  debateLog: DebateEntry[];
}

export interface SwarmIteration {
  iteration: number;
  agentResults: AgentResult[];
  consensusScore: number;
  consensusReached: boolean;
  improvementDelta: number;
  debateLog: DebateEntry[];
}

export interface SwarmResult {
  swarmId: string;
  taskId: string;
  output: unknown;
  iterations: SwarmIteration[];
  totalDurationMs: number;
  totalTokens: { input: number; output: number };
  qualityScore: number;
  finalConsensus: ConsensusOutcome;
}

export interface SwarmExecutionContext {
  taskDescription: string;
  inputData: unknown;
  correlationId: string;
  parentSwarmId?: string;
}

// Role-based weights for consensus voting
export const ROLE_WEIGHTS: Record<AgentRole, number> = {
  coordinator: 1.0,
  research: 0.8,
  analysis: 1.5,
  verification: 1.3,
  critic: 1.2,
  synthesis: 1.4,
  qa: 1.1,
};
