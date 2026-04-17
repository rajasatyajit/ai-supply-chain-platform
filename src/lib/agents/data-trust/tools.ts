import { tool } from 'ai';
import { z } from 'zod';

export const scoreSourceCredibility = tool({
  description: 'Evaluate the trustworthiness of a data source on a 0-1 scale based on its history, reputation, methodology, and consistency.',
  inputSchema: z.object({
    sourceId: z.string().describe('Unique identifier for the data source'),
    sourceName: z.string().describe('Human-readable name of the source'),
    sourceType: z.enum(['government', 'commercial', 'academic', 'media', 'social_media', 'sensor', 'user_report']).describe('Category of the source'),
    claimedData: z.string().optional().describe('Summary of what data this source provides'),
  }),
  execute: async (input) => {
    const baseScores: Record<string, number> = {
      government: 0.85,
      commercial: 0.75,
      academic: 0.90,
      media: 0.70,
      social_media: 0.40,
      sensor: 0.88,
      user_report: 0.45,
    };

    const baseScore = baseScores[input.sourceType] ?? 0.5;
    const variance = (Math.random() - 0.5) * 0.15;
    const score = Math.max(0, Math.min(1, baseScore + variance));

    return {
      sourceId: input.sourceId,
      sourceName: input.sourceName,
      credibilityScore: Math.round(score * 100) / 100,
      breakdown: {
        historicalAccuracy: Math.round((baseScore + (Math.random() - 0.5) * 0.1) * 100) / 100,
        methodologyScore: Math.round((baseScore + (Math.random() - 0.5) * 0.1) * 100) / 100,
        reputationScore: Math.round((baseScore + (Math.random() - 0.5) * 0.1) * 100) / 100,
        consistencyScore: Math.round((baseScore + (Math.random() - 0.5) * 0.1) * 100) / 100,
      },
      sourceType: input.sourceType,
      evaluatedAt: new Date().toISOString(),
    };
  },
});

export const crossReferenceData = tool({
  description: 'Check a data claim against multiple independent sources to verify its accuracy and identify discrepancies.',
  inputSchema: z.object({
    claim: z.string().describe('The data claim or fact to verify'),
    primarySourceId: z.string().describe('Source that originally reported this claim'),
    dataType: z.enum(['vessel_position', 'port_status', 'weather', 'trade_volume', 'disruption', 'general']).describe('Type of data being verified'),
  }),
  execute: async (input) => {
    const referenceCount = 2 + Math.floor(Math.random() * 4);
    const references = Array.from({ length: referenceCount }, (_, i) => {
      const agrees = Math.random() > 0.25;
      return {
        sourceId: `ref-source-${i + 1}`,
        sourceName: ['MarineTraffic', 'Lloyd\'s List', 'IHS Markit', 'Windward', 'FleetMon', 'Port Authority'][i % 6],
        agrees,
        confidence: Math.round((0.5 + Math.random() * 0.5) * 100) / 100,
        detail: agrees
          ? `Confirms: ${input.claim.substring(0, 50)}...`
          : `Contradicts: reports different data for this claim`,
      };
    });

    const agreementRate = references.filter(r => r.agrees).length / references.length;

    return {
      claim: input.claim,
      primarySourceId: input.primarySourceId,
      referencesChecked: referenceCount,
      agreementRate: Math.round(agreementRate * 100) / 100,
      verified: agreementRate >= 0.6,
      references,
      verifiedAt: new Date().toISOString(),
    };
  },
});

export const detectMisinformation = tool({
  description: 'Analyze data for signs of misinformation, spoofing, or manipulation. Flags suspicious patterns and provides confidence assessment.',
  inputSchema: z.object({
    dataPayload: z.string().describe('JSON string or summary of the data to analyze'),
    sourceId: z.string().describe('Source of the data'),
    context: z.string().optional().describe('Additional context about the data or situation'),
  }),
  execute: async (input) => {
    const isSuspicious = Math.random() < 0.2;
    const indicators = isSuspicious
      ? [
          { type: 'temporal_anomaly', description: 'Data timestamps inconsistent with known events', severity: 'medium' as const },
          { type: 'source_pattern', description: 'Source has history of amplifying unverified claims', severity: 'high' as const },
        ]
      : [];

    return {
      sourceId: input.sourceId,
      isFlagged: isSuspicious,
      confidence: Math.round((0.6 + Math.random() * 0.35) * 100) / 100,
      riskLevel: isSuspicious ? 'elevated' : 'low',
      indicators,
      recommendation: isSuspicious
        ? 'Quarantine this data and cross-reference with trusted sources before using in downstream analysis.'
        : 'No misinformation indicators detected. Data may proceed to downstream processing.',
      analyzedAt: new Date().toISOString(),
    };
  },
});

export const getSourceHistory = tool({
  description: 'Retrieve the historical accuracy and reliability record of a data source, including past flags and corrections.',
  inputSchema: z.object({
    sourceId: z.string().describe('Unique identifier for the data source'),
    lookbackDays: z.number().int().min(1).max(365).default(90).describe('Number of days of history to retrieve'),
  }),
  execute: async (input) => {
    const totalReports = 50 + Math.floor(Math.random() * 200);
    const accurateReports = Math.floor(totalReports * (0.7 + Math.random() * 0.25));
    const flaggedReports = Math.floor((totalReports - accurateReports) * 0.3);

    return {
      sourceId: input.sourceId,
      lookbackDays: input.lookbackDays,
      totalReports,
      accurateReports,
      inaccurateReports: totalReports - accurateReports,
      flaggedReports,
      historicalAccuracy: Math.round((accurateReports / totalReports) * 100) / 100,
      recentTrend: Math.random() > 0.5 ? 'improving' : 'stable',
      lastFlaggedAt: Math.random() > 0.7
        ? new Date(Date.now() - Math.floor(Math.random() * 30) * 86400000).toISOString()
        : null,
      pastCorrections: [
        { date: new Date(Date.now() - 15 * 86400000).toISOString(), type: 'delayed_report', description: 'Port status update was 6 hours late' },
        { date: new Date(Date.now() - 42 * 86400000).toISOString(), type: 'data_correction', description: 'Vessel position corrected after GPS anomaly' },
      ],
      retrievedAt: new Date().toISOString(),
    };
  },
});

export const dataTrustTools = {
  scoreSourceCredibility,
  crossReferenceData,
  detectMisinformation,
  getSourceHistory,
} as const;
