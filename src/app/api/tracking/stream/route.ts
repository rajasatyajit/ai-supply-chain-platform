/**
 * SSE endpoint for real-time vessel position streaming.
 * Clients subscribe with bounding box and receive position updates every N seconds.
 *
 * Usage: GET /api/tracking/stream?south=-60&west=-180&north=70&east=180&interval=5
 */

import { NextRequest } from 'next/server';
import { getVesselPositionsInBBox, getVesselPositions } from '@/lib/tracking/simulator';
import { vesselTrackingConnections, vesselTrackingCount } from '@/lib/metrics/registry';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const south = parseFloat(params.get('south') ?? '-90');
  const west = parseFloat(params.get('west') ?? '-180');
  const north = parseFloat(params.get('north') ?? '90');
  const east = parseFloat(params.get('east') ?? '180');
  const intervalSec = Math.max(1, Math.min(30, parseInt(params.get('interval') ?? '5')));
  const hasBbox = params.has('south');

  const encoder = new TextEncoder();

  vesselTrackingConnections.inc();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: string) => {
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      };

      // Send initial positions immediately
      try {
        const positions = hasBbox
          ? getVesselPositionsInBBox(south, west, north, east)
          : getVesselPositions();
        vesselTrackingCount.set(positions.length);
        send(JSON.stringify({ type: 'positions', vessels: positions, count: positions.length }));
      } catch {
        send(JSON.stringify({ type: 'error', message: 'Failed to get initial positions' }));
      }

      // Stream updates at configured interval
      const intervalMs = intervalSec * 1000;
      let running = true;

      const timer = setInterval(() => {
        if (!running) return;
        try {
          const positions = hasBbox
            ? getVesselPositionsInBBox(south, west, north, east)
            : getVesselPositions();
          send(JSON.stringify({ type: 'positions', vessels: positions, count: positions.length }));
        } catch {
          // Stream may have been closed
          running = false;
          clearInterval(timer);
        }
      }, intervalMs);

      // Keep alive heartbeat every 30s
      const heartbeat = setInterval(() => {
        if (!running) return;
        try {
          controller.enqueue(encoder.encode(': heartbeat\n\n'));
        } catch {
          running = false;
          clearInterval(heartbeat);
          clearInterval(timer);
        }
      }, 30_000);

      // Clean up on abort
      req.signal.addEventListener('abort', () => {
        running = false;
        clearInterval(timer);
        clearInterval(heartbeat);
        vesselTrackingConnections.dec();
        try { controller.close(); } catch { /* already closed */ }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no', // Disable nginx buffering
    },
  });
}
