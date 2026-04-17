/**
 * Vessel tracking snapshot API — returns current positions as JSON.
 * Use /api/tracking/stream for SSE real-time updates.
 */

import { NextRequest } from 'next/server';
import { getVesselPositionsInBBox, getVesselPositions } from '@/lib/tracking/simulator';

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const south = params.get('south') ? parseFloat(params.get('south')!) : undefined;
  const west = params.get('west') ? parseFloat(params.get('west')!) : undefined;
  const north = params.get('north') ? parseFloat(params.get('north')!) : undefined;
  const east = params.get('east') ? parseFloat(params.get('east')!) : undefined;

  const hasBbox = south !== undefined && west !== undefined && north !== undefined && east !== undefined;
  const positions = hasBbox
    ? getVesselPositionsInBBox(south, west, north, east)
    : getVesselPositions();

  return Response.json({
    vessels: positions,
    count: positions.length,
    timestamp: Date.now(),
  });
}
