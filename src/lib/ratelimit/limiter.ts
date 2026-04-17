import { prisma } from '@/lib/db/client';
import { PLANS } from '@/lib/billing/plans';
import type { Plan } from '@/generated/prisma/enums';

export async function checkRateLimit(
  userId: string,
  plan: Plan
): Promise<{
  allowed: boolean;
  remaining: number;
  resetMs: number;
}> {
  const planConfig = PLANS[plan];
  const rate = planConfig.rateLimit.requestsPerMinute;
  const maxTokens = rate * 2; // burst = 2x rate
  const refillRate = rate / 60_000; // tokens per millisecond

  const bucketId = `ratelimit:${userId}`;
  const now = new Date();
  const nowMs = now.getTime();

  // Use a transaction to atomically read + update the bucket
  const result = await prisma.$transaction(async (tx) => {
    let bucket = await tx.rateLimitBucket.findUnique({
      where: { id: bucketId },
    });

    if (!bucket) {
      // First request: create bucket with maxTokens - 1 (consuming one token)
      await tx.rateLimitBucket.create({
        data: {
          id: bucketId,
          tokens: maxTokens - 1,
          lastRefill: now,
        },
      });

      return {
        allowed: true,
        remaining: maxTokens - 1,
        resetMs: Math.ceil(1 / refillRate),
      };
    }

    // Calculate refilled tokens
    const elapsedMs = nowMs - bucket.lastRefill.getTime();
    const refilledTokens = Math.min(
      maxTokens,
      bucket.tokens + elapsedMs * refillRate
    );

    if (refilledTokens < 1) {
      // Not enough tokens - calculate when one token will be available
      const deficit = 1 - refilledTokens;
      const waitMs = Math.ceil(deficit / refillRate);

      return {
        allowed: false,
        remaining: 0,
        resetMs: waitMs,
      };
    }

    // Consume one token
    const newTokens = refilledTokens - 1;

    await tx.rateLimitBucket.update({
      where: { id: bucketId },
      data: {
        tokens: newTokens,
        lastRefill: now,
      },
    });

    const resetMs =
      newTokens >= maxTokens
        ? 0
        : Math.ceil((maxTokens - newTokens) / refillRate);

    return {
      allowed: true,
      remaining: Math.floor(newTokens),
      resetMs,
    };
  });

  return result;
}
