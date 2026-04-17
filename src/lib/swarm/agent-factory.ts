import { ToolLoopAgent, stepCountIs, tool } from 'ai';
import type { AgentConfig, AgentRole } from './types';
import { ollama } from '@/lib/ai/provider';

const ROLE_SYSTEM_PREFIXES: Record<AgentRole, string> = {
  coordinator: 'You are the Coordinator Agent. You assign tasks, manage execution flow, and synthesize context from previous iterations. Produce clear task assignments and summaries.',
  research: 'You are the Research Agent. You gather raw information, search for data, and collect evidence. Be thorough and cite sources. Report confidence in each finding.',
  analysis: 'You are the Analysis Agent. You process and interpret data from the Research Agent. Identify patterns, correlations, and anomalies. Quantify your findings.',
  verification: 'You are the Verification Agent. You independently validate conclusions from other agents. Cross-check facts, verify data consistency, and flag discrepancies.',
  critic: 'You are the Critic Agent. Challenge all conclusions. Identify weaknesses, gaps, biases, and alternative explanations. Your job is to stress-test the output.',
  synthesis: 'You are the Synthesis Agent. Merge all validated findings into a coherent, structured output. Resolve conflicts between agents and produce the final answer.',
  qa: 'You are the Quality Assurance Agent. Validate that the final output meets schema requirements, is internally consistent, complete, and actionable.',
};

export function createSwarmAgent(config: AgentConfig): ToolLoopAgent {
  const systemPrompt = `${ROLE_SYSTEM_PREFIXES[config.role]}\n\n${config.instructions}\n\nIMPORTANT: Always include a confidence score (0.0 to 1.0) in your response using the format [CONFIDENCE: X.XX]. Also include your reasoning prefixed with [REASONING:].`;

  return new ToolLoopAgent({
    model: ollama(config.model),
    instructions: systemPrompt,
    tools: config.tools as Record<string, ReturnType<typeof tool>>,
    stopWhen: stepCountIs(config.maxSteps ?? 15),
  });
}

export function parseAgentOutput(text: string): {
  confidence: number;
  reasoning: string;
  content: string;
} {
  const confidenceMatch = text.match(/\[CONFIDENCE:\s*([\d.]+)\]/i);
  const reasoningMatch = text.match(/\[REASONING:\s*([\s\S]*?)(?:\]|$)/i);

  const confidence = confidenceMatch ? Math.min(1, Math.max(0, parseFloat(confidenceMatch[1]))) : 0.5;
  const reasoning = reasoningMatch ? reasoningMatch[1].trim() : 'No explicit reasoning provided';

  let content = text
    .replace(/\[CONFIDENCE:\s*[\d.]+\]/gi, '')
    .replace(/\[REASONING:\s*[\s\S]*?\]/gi, '')
    .trim();

  if (!content) content = text;

  return { confidence, reasoning, content };
}
