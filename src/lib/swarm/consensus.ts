import type {
  AgentResult,
  AgentRole,
  ConsensusOutcome,
  ConsensusStrategy,
  DebateEntry,
} from './types';
import { ROLE_WEIGHTS } from './types';

export function computeConsensus(
  results: AgentResult[],
  strategy: ConsensusStrategy,
  threshold: number
): ConsensusOutcome {
  switch (strategy) {
    case 'weighted-vote':
      return weightedVoteConsensus(results, threshold);
    case 'majority':
      return majorityConsensus(results, threshold);
    case 'unanimous':
      return unanimousConsensus(results, threshold);
  }
}

function weightedVoteConsensus(
  results: AgentResult[],
  threshold: number
): ConsensusOutcome {
  let totalWeight = 0;
  let weightedConfidence = 0;
  const debateLog: DebateEntry[] = [];
  const agreements: string[] = [];
  const disagreements: string[] = [];

  for (const result of results) {
    const weight = ROLE_WEIGHTS[result.role];
    totalWeight += weight;
    weightedConfidence += result.confidence * weight;

    debateLog.push({
      agentRole: result.role,
      position: typeof result.output === 'string' ? result.output.slice(0, 200) : JSON.stringify(result.output).slice(0, 200),
      evidence: [result.reasoning],
      confidence: result.confidence,
      timestamp: new Date(),
    });

    if (result.confidence >= threshold) {
      agreements.push(`${result.role}: confidence ${result.confidence.toFixed(2)}`);
    } else {
      disagreements.push(`${result.role}: confidence ${result.confidence.toFixed(2)} below threshold`);
    }
  }

  // Critic agent reduces score if it found weaknesses
  const criticResult = results.find(r => r.role === 'critic');
  let criticPenalty = 0;
  if (criticResult && criticResult.confidence < 0.5) {
    criticPenalty = (0.5 - criticResult.confidence) * ROLE_WEIGHTS['critic'] * 0.5;
  }

  const consensusScore = totalWeight > 0
    ? Math.max(0, (weightedConfidence / totalWeight) - criticPenalty)
    : 0;

  return {
    consensusReached: consensusScore >= threshold,
    consensusScore,
    agreements,
    disagreements,
    debateLog,
  };
}

function majorityConsensus(
  results: AgentResult[],
  threshold: number
): ConsensusOutcome {
  const passing = results.filter(r => r.confidence >= threshold);
  const failing = results.filter(r => r.confidence < threshold);
  const consensusScore = results.length > 0 ? passing.length / results.length : 0;

  return {
    consensusReached: consensusScore > 0.5,
    consensusScore,
    agreements: passing.map(r => `${r.role}: passed (${r.confidence.toFixed(2)})`),
    disagreements: failing.map(r => `${r.role}: failed (${r.confidence.toFixed(2)})`),
    debateLog: results.map(r => ({
      agentRole: r.role,
      position: typeof r.output === 'string' ? r.output.slice(0, 200) : JSON.stringify(r.output).slice(0, 200),
      evidence: [r.reasoning],
      confidence: r.confidence,
      timestamp: new Date(),
    })),
  };
}

function unanimousConsensus(
  results: AgentResult[],
  threshold: number
): ConsensusOutcome {
  const allPass = results.every(r => r.confidence >= threshold);
  const avgConfidence = results.length > 0
    ? results.reduce((sum, r) => sum + r.confidence, 0) / results.length
    : 0;

  return {
    consensusReached: allPass,
    consensusScore: avgConfidence,
    agreements: allPass ? results.map(r => `${r.role}: ${r.confidence.toFixed(2)}`) : [],
    disagreements: allPass ? [] : results.filter(r => r.confidence < threshold).map(r => `${r.role}: ${r.confidence.toFixed(2)}`),
    debateLog: results.map(r => ({
      agentRole: r.role,
      position: typeof r.output === 'string' ? r.output.slice(0, 200) : JSON.stringify(r.output).slice(0, 200),
      evidence: [r.reasoning],
      confidence: r.confidence,
      timestamp: new Date(),
    })),
  };
}

export function measureImprovement(
  current: ConsensusOutcome,
  previous?: ConsensusOutcome
): number {
  if (!previous) return current.consensusScore;
  return current.consensusScore - previous.consensusScore;
}
