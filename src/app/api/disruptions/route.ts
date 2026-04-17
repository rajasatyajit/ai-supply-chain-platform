import { detectDisruptions } from '@/lib/disruptions/detector';

export async function GET() {
  const disruptions = await detectDisruptions();
  return Response.json({
    disruptions,
    count: disruptions.length,
    bySeverity: {
      critical: disruptions.filter(d => d.severity === 'critical').length,
      high: disruptions.filter(d => d.severity === 'high').length,
      medium: disruptions.filter(d => d.severity === 'medium').length,
      low: disruptions.filter(d => d.severity === 'low').length,
    },
  });
}
