import { runSwarmWorkflow } from '../swarm-execution';
import { eventBus } from '@/lib/events/bus';
import { v4 as uuidv4 } from 'uuid';

async function getDisruptionConfig() {
  const { getDisruptionSwarmConfig } = await import('@/lib/agents/disruption/config');
  return getDisruptionSwarmConfig();
}

/**
 * Disruption Detection Workflow
 *
 * Triggered by data.collected events or on a schedule.
 * Analyzes recent data for anomalies and classifies disruptions.
 *
 * Flow:
 * 1. Receive collected data
 * 2. Run anomaly detection
 * 3. Classify disruption type and severity
 * 4. Estimate duration and impact
 * 5. Publish disruption.detected events
 */
export async function runDisruptionDetection(
  collectedData: unknown,
  correlationId?: string
): Promise<void> {
  const cid = correlationId ?? uuidv4();

  try {
    const config = await getDisruptionConfig();
    const result = await runSwarmWorkflow(
      config,
      'Analyze collected data for supply chain disruptions, anomalies, and emerging risks',
      collectedData,
      cid
    );

    // Parse disruptions from output and publish events
    const output = result.output;
    if (output && typeof output === 'object') {
      await eventBus.publish({
        id: uuidv4(),
        type: 'disruption.detected',
        timestamp: new Date(),
        source: 'disruption-detection',
        payload: output,
        correlationId: cid,
      });
    }
  } catch (error) {
    console.error('[DisruptionDetection] Analysis failed:', error);
  }
}
