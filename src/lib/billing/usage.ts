import { prisma } from '@/lib/db/client';
import { PLANS } from '@/lib/billing/plans';
import type { Plan } from '@/generated/prisma/enums';

type UsageType = 'apiCalls' | 'routeComputations' | 'swarmExecutions' | 'mcpToolCalls';

const OVERAGE_FIELD_MAP: Record<UsageType, string> = {
  apiCalls: 'overageApiCalls',
  routeComputations: 'overageRouteCalls',
  swarmExecutions: 'overageSwarmCalls',
  mcpToolCalls: 'overageMcpCalls',
};

const CALL_TYPE_MAP: Record<UsageType, string> = {
  apiCalls: 'API',
  routeComputations: 'ROUTE',
  swarmExecutions: 'SWARM',
  mcpToolCalls: 'MCP',
};

async function getUserSubscription(userId: string) {
  const subscription = await prisma.subscription.findUnique({
    where: { userId },
  });

  if (!subscription) {
    throw new Error(`No subscription found for user ${userId}`);
  }

  return subscription;
}

export async function getCurrentUsage(userId: string) {
  const subscription = await getUserSubscription(userId);

  let usage = await prisma.usage.findUnique({
    where: {
      userId_periodStart: {
        userId,
        periodStart: subscription.currentPeriodStart,
      },
    },
  });

  if (!usage) {
    usage = await prisma.usage.create({
      data: {
        userId,
        periodStart: subscription.currentPeriodStart,
        periodEnd: subscription.currentPeriodEnd,
      },
    });
  }

  return usage;
}

async function getOverageAllowance(
  userId: string,
  type: UsageType
): Promise<number> {
  const callType = CALL_TYPE_MAP[type];

  const overages = await prisma.overagePayment.findMany({
    where: {
      userId,
      callType: callType as 'API' | 'ROUTE' | 'SWARM' | 'MCP',
      status: 'PAID',
    },
  });

  return overages.reduce((sum, o) => sum + o.callsPurchased, 0);
}

export async function incrementUsage(
  userId: string,
  type: UsageType
): Promise<{
  allowed: boolean;
  current: number;
  limit: number;
  isOverage: boolean;
}> {
  return prisma.$transaction(async (tx) => {
    const subscription = await tx.subscription.findUnique({
      where: { userId },
    });

    if (!subscription) {
      throw new Error(`No subscription found for user ${userId}`);
    }

    const plan = PLANS[subscription.plan];
    const limit = plan.limits[type];

    let usage = await tx.usage.findUnique({
      where: {
        userId_periodStart: {
          userId,
          periodStart: subscription.currentPeriodStart,
        },
      },
    });

    if (!usage) {
      usage = await tx.usage.create({
        data: {
          userId,
          periodStart: subscription.currentPeriodStart,
          periodEnd: subscription.currentPeriodEnd,
        },
      });
    }

    const currentCount = usage[type];
    const overageField = OVERAGE_FIELD_MAP[type] as keyof typeof usage;
    const currentOverageCount = usage[overageField] as number;

    // Within plan limits
    if (currentCount < limit) {
      const updated = await tx.usage.update({
        where: { id: usage.id },
        data: { [type]: { increment: 1 } },
      });

      return {
        allowed: true,
        current: updated[type],
        limit,
        isOverage: false,
      };
    }

    // Past plan limits - check overage for paid plans
    if (plan.overage !== null) {
      const overageAllowance = await getOverageAllowanceInTx(
        tx,
        userId,
        type
      );

      if (currentOverageCount < overageAllowance) {
        const updated = await tx.usage.update({
          where: { id: usage.id },
          data: { [OVERAGE_FIELD_MAP[type]]: { increment: 1 } },
        });

        return {
          allowed: true,
          current: currentCount,
          limit,
          isOverage: true,
        };
      }
    }

    // Blocked
    return {
      allowed: false,
      current: currentCount,
      limit,
      isOverage: false,
    };
  });
}

async function getOverageAllowanceInTx(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
  type: UsageType
): Promise<number> {
  const callType = CALL_TYPE_MAP[type];

  const overages = await tx.overagePayment.findMany({
    where: {
      userId,
      callType: callType as 'API' | 'ROUTE' | 'SWARM' | 'MCP',
      status: 'PAID',
    },
  });

  return overages.reduce((sum, o) => sum + o.callsPurchased, 0);
}

export async function checkUsageLimit(
  userId: string,
  type: UsageType
): Promise<{
  allowed: boolean;
  current: number;
  limit: number;
  remaining: number;
}> {
  const subscription = await getUserSubscription(userId);
  const plan = PLANS[subscription.plan];
  const limit = plan.limits[type];
  const usage = await getCurrentUsage(userId);
  const current = usage[type];
  const remaining = Math.max(0, limit - current);

  let allowed = current < limit;

  if (!allowed && plan.overage !== null) {
    const overageField = OVERAGE_FIELD_MAP[type] as keyof typeof usage;
    const currentOverage = usage[overageField] as number;
    const overageAllowance = await getOverageAllowance(userId, type);
    allowed = currentOverage < overageAllowance;
  }

  return { allowed, current, limit, remaining };
}

export async function getUsageSummary(userId: string): Promise<{
  plan: Plan;
  usage: Record<
    UsageType,
    { current: number; limit: number; percentage: number; overage: number }
  >;
}> {
  const subscription = await getUserSubscription(userId);
  const plan = PLANS[subscription.plan];
  const usage = await getCurrentUsage(userId);

  const types: UsageType[] = [
    'apiCalls',
    'routeComputations',
    'swarmExecutions',
    'mcpToolCalls',
  ];

  const result = {} as Record<
    UsageType,
    { current: number; limit: number; percentage: number; overage: number }
  >;

  for (const type of types) {
    const current = usage[type];
    const limit = plan.limits[type];
    const overageField = OVERAGE_FIELD_MAP[type] as keyof typeof usage;
    const overage = usage[overageField] as number;

    result[type] = {
      current,
      limit,
      percentage: limit > 0 ? Math.round((current / limit) * 100) : 0,
      overage,
    };
  }

  return {
    plan: subscription.plan,
    usage: result,
  };
}
