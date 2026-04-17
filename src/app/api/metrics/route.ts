import { metricsRegistry, discoveryQueueDepth, vesselTrackingCount } from '@/lib/metrics/registry';
import { getQueueDepth } from '@/lib/discovery/discovery-db';
import { getVesselPositions } from '@/lib/tracking/simulator';

export async function GET() {
  // Update gauges that need to be sampled at scrape time
  discoveryQueueDepth.set(getQueueDepth());
  try {
    vesselTrackingCount.set(getVesselPositions().length);
  } catch { /* simulator may not be initialized */ }

  const metrics = await metricsRegistry.metrics();
  return new Response(metrics, {
    headers: { 'Content-Type': metricsRegistry.contentType },
  });
}
