import { buildSwarmConfig } from '@/config/swarms';
import { DisruptionDetectionOutput } from '@/lib/models/disruption';
import { disruptionTools } from './tools';

const agentInstructions: Partial<Record<string, string>> = {
  coordinator: `You coordinate disruption detection and classification. Assign agents to analyze incoming data for anomalies, classify detected disruptions by type and severity, estimate durations, and assess impact on the logistics network. Prioritize high-severity events.`,
  research: `You investigate potential disruptions by analyzing anomalies in collected data. Use analyzeAnomalies to scan for unusual patterns and checkHistoricalDisruptions to compare with past events. Gather as much evidence as possible for each potential disruption.`,
  analysis: `You classify and assess detected disruptions. Use classifyDisruption to categorize events and estimateDisruptionDuration to predict their timeline. Use assessDisruptionImpact to determine which network nodes and edges are affected.`,
  verification: `You verify disruption reports by cross-checking evidence, validating severity classifications, and confirming affected areas. Ensure we are not raising false alarms or missing real disruptions.`,
  critic: `You challenge disruption assessments. Are severity levels appropriate? Could we be over-reacting to minor events or under-estimating cascading failures? Check if estimated durations align with historical precedent.`,
  synthesis: `You compile all verified disruptions into the final DisruptionDetectionOutput. Produce a clear summary, count high-severity events, and ensure all disruption objects are fully populated with sources, confidence, and timestamps.`,
  qa: `You validate the output schema. Verify that totalDetected matches the disruptions array length, highSeverityCount is correct, all disruption objects have required fields, and confidence scores are reasonable.`,
};

const agentTools: Partial<Record<string, Record<string, unknown>>> = {
  research: disruptionTools,
  analysis: disruptionTools,
  verification: disruptionTools,
  critic: disruptionTools,
};

export function getDisruptionSwarmConfig() {
  return buildSwarmConfig(
    'disruption-detection',
    'Disruption Detection',
    'Detects, classifies, and assesses supply chain disruptions from multiple data signals including weather, geopolitical events, and operational anomalies',
    DisruptionDetectionOutput,
    agentInstructions,
    agentTools,
    { maxIterations: 3, qualityThreshold: 0.85 }
  );
}
