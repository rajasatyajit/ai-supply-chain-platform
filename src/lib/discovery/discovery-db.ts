/**
 * Performance-isolated database client for the discovery pipeline.
 * Separate PrismaClient with its own connection pool — never contends
 * with the serving-path prisma client.
 */

import { PrismaClient } from '@/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// Separate PrismaClient with its own PrismaPg adapter / connection pool.
// Completely independent from the serving-path client in @/lib/db/client.
function createDiscoveryClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL required for discovery DB');
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter }) as unknown as PrismaClient;
}

export const discoveryPrisma = createDiscoveryClient();

// ── Bounded Write Queue ──────────────────────────────────────────────────────

type WriteOp = () => Promise<void>;

const MAX_QUEUE_SIZE = 500;
const BATCH_SIZE = 50;
const BATCH_DELAY_MS = 100;

let queue: WriteOp[] = [];
let processing = false;
let droppedCount = 0;

/** Enqueue a write operation. Returns false if queue is full (backpressure). */
export function enqueueWrite(op: WriteOp): boolean {
  if (queue.length >= MAX_QUEUE_SIZE) {
    droppedCount++;
    return false;
  }
  queue.push(op);
  if (!processing) processQueue();
  return true;
}

/** Number of ops dropped due to backpressure. */
export function getDroppedCount(): number { return droppedCount; }

/** Current queue depth. */
export function getQueueDepth(): number { return queue.length; }

async function processQueue(): Promise<void> {
  if (processing) return;
  processing = true;

  while (queue.length > 0) {
    const batch = queue.splice(0, BATCH_SIZE);
    await Promise.allSettled(batch.map(op => op()));
    if (queue.length > 0) {
      await new Promise(r => setTimeout(r, BATCH_DELAY_MS));
    }
  }

  processing = false;
}
