import { buildSwarmConfig } from '@/config/swarms';
import { z } from 'zod';
import { dataTrustTools } from './tools';

export const DataTrustOutput = z.object({
  sourcesEvaluated: z.number().int().min(0),
  averageCredibility: z.number().min(0).max(1),
  flaggedSources: z.array(z.object({
    sourceId: z.string(),
    sourceName: z.string(),
    credibilityScore: z.number().min(0).max(1),
    reason: z.string(),
    flagType: z.enum(['low_credibility', 'misinformation', 'inconsistent', 'outdated', 'unverifiable']),
  })),
  trustReport: z.string(),
});

export type DataTrustOutput = z.infer<typeof DataTrustOutput>;

const agentInstructions: Partial<Record<string, string>> = {
  coordinator: `You coordinate the data trust evaluation pipeline. Assign source credibility scoring, cross-referencing, and misinformation detection tasks. Ensure every data source feeding into the platform is evaluated before downstream swarms consume it.`,
  research: `You research the provenance and track record of data sources. Use tools to score credibility, retrieve historical accuracy, and identify the origin of each data point. Look for signs of spoofed or manipulated data.`,
  analysis: `You analyze patterns across sources to detect systematic biases, coordinated misinformation, or data poisoning attempts. Compare credibility scores across source categories and flag anomalies.`,
  verification: `You cross-reference data claims against multiple independent sources. Use the crossReferenceData and detectMisinformation tools to verify key claims and flag discrepancies.`,
  critic: `You challenge the trust assessments. Are we being too trusting of institutional sources? Too skeptical of newer sources? Look for blind spots in our credibility methodology.`,
  synthesis: `You compile all trust evaluations into the final DataTrustOutput. Calculate aggregate credibility scores, summarize flagged sources, and produce a human-readable trust report.`,
  qa: `You validate the trust output for consistency. Verify that averageCredibility correctly reflects source scores, flaggedSources are properly categorized, and the trustReport accurately summarizes findings.`,
};

const agentTools: Partial<Record<string, Record<string, unknown>>> = {
  research: dataTrustTools,
  verification: dataTrustTools,
  analysis: dataTrustTools,
};

export function getDataTrustSwarmConfig() {
  return buildSwarmConfig(
    'data-trust',
    'Data Trust',
    'Evaluates source reliability, cross-references data, and detects misinformation across all collected intelligence',
    DataTrustOutput,
    agentInstructions,
    agentTools,
    { maxIterations: 3, qualityThreshold: 0.8 }
  );
}
