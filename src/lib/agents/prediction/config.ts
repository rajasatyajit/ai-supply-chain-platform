import { buildSwarmConfig } from '@/config/swarms';
import { PredictionOutput } from '@/lib/models/risk';
import {
  analyzeHistoricalPatterns,
  computeRiskScore,
  forecastCongestion,
  analyzeGeopoliticalIndicators,
  generateScenarios,
  predictionTools,
} from './tools';

export function getPredictiveIntelligenceSwarmConfig() {
  return buildSwarmConfig(
    'predictive-intelligence',
    'Predictive Intelligence',
    'Forecasts supply chain disruptions weeks ahead using historical patterns, geopolitical signals, and probabilistic risk models.',
    PredictionOutput,
    {
      coordinator: 'Orchestrate predictive analysis by delegating historical pattern analysis, risk scoring, congestion forecasting, and geopolitical monitoring to specialist agents. Synthesize findings into actionable forecasts.',
      research: 'Gather historical disruption data, geopolitical news feeds, weather forecasts, and economic indicators. Identify emerging risk signals across multiple data sources.',
      analysis: 'Apply time-series analysis and probabilistic models to compute risk scores, forecast congestion, and generate disruption probability estimates. Evaluate indicator trends and correlations.',
      verification: 'Cross-validate predictions against multiple data sources. Check that probability estimates are calibrated and risk scores are consistent with historical base rates.',
      critic: 'Challenge prediction assumptions and confidence levels. Identify potential blind spots, overfitting to recent events, and missing risk factors.',
      synthesis: 'Combine validated forecasts into a coherent prediction output with prioritized risks, confidence intervals, and recommended mitigations.',
      qa: 'Verify the final prediction output conforms to PredictionOutput schema. Ensure all forecasts have valid probability ranges, dates, and mitigation suggestions.',
    },
    {
      research: { analyzeHistoricalPatterns, analyzeGeopoliticalIndicators },
      analysis: { computeRiskScore, forecastCongestion, generateScenarios },
      verification: { analyzeHistoricalPatterns, computeRiskScore },
      synthesis: { generateScenarios },
    },
    {
      maxIterations: 4,
      qualityThreshold: 0.85,
      consensusStrategy: 'weighted-vote',
    }
  );
}
