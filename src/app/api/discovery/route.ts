import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/client';
import { runDiscovery } from '@/lib/discovery/runner';

const DiscoveryRequestSchema = z.object({
  source: z.enum(['overpass', 'ourairports', 'all']).default('overpass'),
  facilityType: z.enum([
    'seaport', 'airport', 'rail_terminal', 'warehouse',
    'factory', 'granary', 'distribution_center', 'all',
  ]).default('all'),
  region: z.object({
    name: z.string().optional(),
    bbox: z.object({
      south: z.number(),
      west: z.number(),
      north: z.number(),
      east: z.number(),
    }).optional(),
  }).optional(),
  limit: z.number().int().min(1).max(50000).default(5000),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const input = DiscoveryRequestSchema.parse(body);

    // Create a discovery run record
    const run = await prisma.discoveryRun.create({
      data: {
        source: input.source,
        region: input.region?.name ?? null,
        facilityType: input.facilityType,
        status: 'running',
      },
    });

    // Run discovery in the background (don't await)
    runDiscovery(run.id, input).catch(async (err) => {
      await prisma.discoveryRun.update({
        where: { id: run.id },
        data: {
          status: 'failed',
          error: err instanceof Error ? err.message : String(err),
          completedAt: new Date(),
        },
      });
    });

    return Response.json({
      runId: run.id,
      status: 'started',
      message: `Discovery run started for ${input.facilityType} facilities via ${input.source}`,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return Response.json({ error: 'Invalid request', details: err.issues }, { status: 400 });
    }
    return Response.json(
      { error: err instanceof Error ? err.message : 'Discovery failed' },
      { status: 500 },
    );
  }
}

// GET: Check status of a discovery run, or list recent runs
export async function GET(req: NextRequest) {
  const runId = req.nextUrl.searchParams.get('runId');

  if (runId) {
    const run = await prisma.discoveryRun.findUnique({ where: { id: runId } });
    if (!run) return Response.json({ error: 'Run not found' }, { status: 404 });
    return Response.json(run);
  }

  // List recent runs
  const runs = await prisma.discoveryRun.findMany({
    orderBy: { startedAt: 'desc' },
    take: 20,
  });

  return Response.json({ runs });
}
