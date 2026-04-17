import { v4 as uuidv4 } from 'uuid';
import { createSwarmAgent, parseAgentOutput } from './agent-factory';
import { computeConsensus, measureImprovement } from './consensus';
import { swarmObservability, toolCallCollector } from './observability';
import { instrumentTools } from './tool-interceptor';
import {
  swarmExecutionDuration, swarmIterationsTotal, swarmConsensusScore,
  agentExecutionDuration, agentConfidence, agentTokensTotal,
  toolCallDuration, toolCallTotal,
} from '@/lib/metrics/registry';
import type {
  SwarmConfig,
  SwarmExecutionContext,
  SwarmIteration,
  SwarmResult,
  AgentResult,
  ConsensusOutcome,
} from './types';

export async function runSwarmIteration(
  config: SwarmConfig,
  context: SwarmExecutionContext,
  previousIterations: SwarmIteration[]
): Promise<SwarmIteration> {
  const iterationNum = previousIterations.length + 1;

  const previousFeedback = previousIterations
    .map(iter => {
      const critic = iter.agentResults.find(r => r.role === 'critic');
      const synthesis = iter.agentResults.find(r => r.role === 'synthesis');
      return `Iteration ${iter.iteration} (consensus: ${iter.consensusScore.toFixed(2)}):\n` +
        `Critic feedback: ${critic?.output ?? 'none'}\n` +
        `Previous output: ${synthesis?.output ? JSON.stringify(synthesis.output).slice(0, 500) : 'none'}`;
    })
    .join('\n\n');

  const basePrompt = [
    `Task: ${context.taskDescription}`,
    `Input data: ${JSON.stringify(context.inputData).slice(0, 2000)}`,
    `Iteration: ${iterationNum} of ${config.maxIterations}`,
    previousFeedback ? `\nPrevious iterations:\n${previousFeedback}` : '',
  ].join('\n');

  const results: AgentResult[] = [];
  const traceId = `${config.id}:${context.correlationId || 'unknown'}`;

  for (const agentConfig of config.agents) {
    // Instrument tools for this agent so every call is traced
    const instrumentedConfig = {
      ...agentConfig,
      tools: instrumentTools(agentConfig.tools as Record<string, ReturnType<typeof import('ai').tool>>),
    };
    const agent = createSwarmAgent(instrumentedConfig);

    // Set collector context so tool calls are attributed to this agent
    toolCallCollector.setContext(traceId, agentConfig.role, iterationNum);

    const priorOutputs = results
      .map(r => `[${r.role.toUpperCase()}] (confidence: ${r.confidence.toFixed(2)}): ${typeof r.output === 'string' ? r.output.slice(0, 300) : JSON.stringify(r.output).slice(0, 300)}`)
      .join('\n');

    const prompt = priorOutputs
      ? `${basePrompt}\n\nOutputs from earlier agents in this iteration:\n${priorOutputs}`
      : basePrompt;

    const start = Date.now();
    try {
      const result = await agent.generate({ prompt });
      const parsed = parseAgentOutput(result.text);

      // Flush tool calls recorded during this agent's execution
      const agentToolCalls = toolCallCollector.flush();
      swarmObservability.stashAgentToolCalls(
        config.id, context.correlationId || 'unknown', iterationNum, agentConfig.role, agentToolCalls
      );

      results.push({
        role: agentConfig.role,
        output: parsed.content,
        confidence: parsed.confidence,
        reasoning: parsed.reasoning,
        tokensUsed: {
          input: result.usage?.inputTokens ?? 0,
          output: result.usage?.outputTokens ?? 0,
        },
        durationMs: Date.now() - start,
      });
    } catch (error) {
      // Still flush any tool calls that happened before the error
      const agentToolCalls = toolCallCollector.flush();
      swarmObservability.stashAgentToolCalls(
        config.id, context.correlationId || 'unknown', iterationNum, agentConfig.role, agentToolCalls
      );

      results.push({
        role: agentConfig.role,
        output: `Error: ${error instanceof Error ? error.message : String(error)}`,
        confidence: 0,
        reasoning: 'Agent execution failed',
        tokensUsed: { input: 0, output: 0 },
        durationMs: Date.now() - start,
      });
    }
  }

  const consensus = computeConsensus(results, config.consensusStrategy, config.qualityThreshold);
  const previousConsensus: ConsensusOutcome | undefined = previousIterations.length > 0
    ? {
        consensusReached: previousIterations[previousIterations.length - 1].consensusReached,
        consensusScore: previousIterations[previousIterations.length - 1].consensusScore,
        agreements: [],
        disagreements: [],
        debateLog: previousIterations[previousIterations.length - 1].debateLog,
      }
    : undefined;
  const improvement = measureImprovement(consensus, previousConsensus);

  return {
    iteration: iterationNum,
    agentResults: results,
    consensusScore: consensus.consensusScore,
    consensusReached: consensus.consensusReached,
    improvementDelta: improvement,
    debateLog: consensus.debateLog,
  };
}

export async function executeSwarm(
  config: SwarmConfig,
  context: SwarmExecutionContext
): Promise<SwarmResult> {
  const taskId = context.correlationId || uuidv4();
  const startTime = Date.now();
  const iterations: SwarmIteration[] = [];

  swarmObservability.startSwarmExecution(config.id, taskId);

  for (let i = 0; i < config.maxIterations; i++) {
    const iteration = await runSwarmIteration(config, context, iterations);
    iterations.push(iteration);

    swarmObservability.recordIteration(config.id, taskId, iteration);

    // Record Prometheus metrics for this iteration
    swarmIterationsTotal.inc({ swarm_id: config.id });
    swarmConsensusScore.set({ swarm_id: config.id }, iteration.consensusScore);

    for (const agentResult of iteration.agentResults) {
      agentExecutionDuration.observe(
        { swarm_id: config.id, agent_role: agentResult.role },
        agentResult.durationMs / 1000,
      );
      agentConfidence.observe(
        { swarm_id: config.id, agent_role: agentResult.role },
        agentResult.confidence,
      );
      agentTokensTotal.inc(
        { swarm_id: config.id, agent_role: agentResult.role, direction: 'input' },
        agentResult.tokensUsed.input,
      );
      agentTokensTotal.inc(
        { swarm_id: config.id, agent_role: agentResult.role, direction: 'output' },
        agentResult.tokensUsed.output,
      );
    }

    // Record tool call metrics from this iteration
    const iterToolCalls = swarmObservability.getToolCalls(config.id, taskId)
      .filter(tc => tc.iteration === iteration.iteration);
    for (const tc of iterToolCalls) {
      toolCallDuration.observe(
        { swarm_id: config.id, agent_role: String(tc.agentRole), tool_name: tc.toolName },
        tc.durationMs / 1000,
      );
      toolCallTotal.inc(
        { swarm_id: config.id, agent_role: String(tc.agentRole), tool_name: tc.toolName, status: tc.status },
      );
    }

    if (iteration.consensusReached && iteration.consensusScore >= config.qualityThreshold) {
      break;
    }

    // Stop if improvement is negligible after at least 2 iterations
    if (i >= 1 && iteration.improvementDelta < 0.01) {
      break;
    }
  }

  const finalIteration = iterations[iterations.length - 1];
  const synthesisOutput = finalIteration.agentResults.find(r => r.role === 'synthesis')?.output;

  const totalTokens = iterations.reduce(
    (acc, iter) => {
      for (const r of iter.agentResults) {
        acc.input += r.tokensUsed.input;
        acc.output += r.tokensUsed.output;
      }
      return acc;
    },
    { input: 0, output: 0 }
  );

  const result: SwarmResult = {
    swarmId: config.id,
    taskId,
    output: synthesisOutput,
    iterations,
    totalDurationMs: Date.now() - startTime,
    totalTokens,
    qualityScore: finalIteration.consensusScore,
    finalConsensus: {
      consensusReached: finalIteration.consensusReached,
      consensusScore: finalIteration.consensusScore,
      agreements: [],
      disagreements: [],
      debateLog: finalIteration.debateLog,
    },
  };

  swarmObservability.completeSwarmExecution(config.id, taskId, result);

  // Record swarm-level Prometheus metrics
  const status = finalIteration.consensusReached ? 'converged' : 'exhausted';
  swarmExecutionDuration.observe(
    { swarm_id: config.id, status },
    result.totalDurationMs / 1000,
  );

  return result;
}
