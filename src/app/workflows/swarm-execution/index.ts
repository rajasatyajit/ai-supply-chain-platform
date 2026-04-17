import { executeSwarm } from '@/lib/swarm/swarm-runner';
import { eventBus } from '@/lib/events/bus';
import { v4 as uuidv4 } from 'uuid';
import type { SwarmConfig, SwarmExecutionContext, SwarmResult } from '@/lib/swarm/types';

/**
 * Generic swarm execution workflow.
 *
 * In production with Vercel Workflow DevKit, this would use:
 *   "use workflow"; directive for durability
 *   "use step"; directive for retryable agent iterations
 *   sleep() between iterations
 *
 * For MVP, this is a plain async function that can be upgraded
 * to a durable workflow by adding the directives.
 */
export async function runSwarmWorkflow(
  config: SwarmConfig,
  taskDescription: string,
  inputData: unknown,
  correlationId?: string
): Promise<SwarmResult> {
  const context: SwarmExecutionContext = {
    taskDescription,
    inputData,
    correlationId: correlationId ?? uuidv4(),
  };

  // Publish swarm start event
  await eventBus.publish({
    id: uuidv4(),
    type: 'swarm.started',
    timestamp: new Date(),
    source: config.id,
    payload: { swarmId: config.id, taskDescription, correlationId: context.correlationId },
    correlationId: context.correlationId,
  });

  try {
    const result = await executeSwarm(config, context);

    // Publish completion event
    await eventBus.publish({
      id: uuidv4(),
      type: 'swarm.complete',
      timestamp: new Date(),
      source: config.id,
      payload: {
        swarmId: config.id,
        taskId: result.taskId,
        qualityScore: result.qualityScore,
        iterationCount: result.iterations.length,
        totalTokens: result.totalTokens,
        durationMs: result.totalDurationMs,
      },
      correlationId: context.correlationId,
    });

    return result;
  } catch (error) {
    // Publish failure event
    await eventBus.publish({
      id: uuidv4(),
      type: 'swarm.failed',
      timestamp: new Date(),
      source: config.id,
      payload: {
        swarmId: config.id,
        error: error instanceof Error ? error.message : String(error),
      },
      correlationId: context.correlationId,
    });
    throw error;
  }
}
