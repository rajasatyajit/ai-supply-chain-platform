/**
 * Tool call interceptor for swarm observability.
 * Wraps each tool's execute function to capture invocation traces
 * without modifying any tool definitions.
 */

import { tool as aiTool } from 'ai';
import { toolCallCollector } from './observability';

type AnyTool = ReturnType<typeof aiTool>;

/** Truncate large objects for storage (avoid blowing up memory). */
function truncate(value: unknown, maxLen: number = 2000): unknown {
  if (value === null || value === undefined) return value;
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  if (str.length <= maxLen) {
    return typeof value === 'string' ? value : JSON.parse(str);
  }
  return str.slice(0, maxLen) + `... [truncated, ${str.length} total]`;
}

/**
 * Wrap a tools record so every tool call is traced.
 * Returns a new tools object with intercepted execute functions.
 * The original tools are not mutated.
 */
export function instrumentTools(
  tools: Record<string, AnyTool>,
): Record<string, AnyTool> {
  const instrumented: Record<string, AnyTool> = {};

  for (const [name, originalTool] of Object.entries(tools)) {
    // Tools from the AI SDK are objects with { description, parameters, execute }
    // We need to wrap the execute function while preserving everything else.
    const origExecute = (originalTool as { execute?: (...args: unknown[]) => Promise<unknown> }).execute;
    if (!origExecute) {
      instrumented[name] = originalTool;
      continue;
    }

    // Create a proxy that intercepts the execute call
    instrumented[name] = new Proxy(originalTool, {
      get(target, prop, receiver) {
        if (prop === 'execute') {
          return async (...args: unknown[]) => {
            const startTime = new Date();
            const start = performance.now();
            try {
              const result = await origExecute.apply(target, args);
              const durationMs = Math.round(performance.now() - start);
              toolCallCollector.record({
                toolName: name,
                input: truncate(args[0]),
                output: truncate(result),
                startTime,
                endTime: new Date(),
                durationMs,
                status: 'ok',
              });
              return result;
            } catch (error) {
              const durationMs = Math.round(performance.now() - start);
              toolCallCollector.record({
                toolName: name,
                input: truncate(args[0]),
                error: error instanceof Error ? error.message : String(error),
                startTime,
                endTime: new Date(),
                durationMs,
                status: 'error',
              });
              throw error;
            }
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    });
  }

  return instrumented;
}
