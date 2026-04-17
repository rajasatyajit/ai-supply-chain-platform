import type { Plan } from '@/generated/prisma/enums';

export interface PlanLimits {
  apiCalls: number;
  routeComputations: number;
  swarmExecutions: number;
  mcpToolCalls: number;
}

export interface OverageRates {
  apiCallRate: number;
  routeRate: number;
  swarmRate: number;
  mcpRate: number;
}

export interface RateLimitConfig {
  requestsPerMinute: number;
}

export interface PlanConfig {
  name: string;
  price: number;
  priceId: string | null;
  limits: PlanLimits;
  rateLimit: RateLimitConfig;
  overage: OverageRates | null;
}

export const PLANS: Record<Plan, PlanConfig> = {
  FREE: {
    name: 'Free',
    price: 0,
    priceId: null,
    limits: {
      apiCalls: 100,
      routeComputations: 10,
      swarmExecutions: 0,
      mcpToolCalls: 20,
    },
    rateLimit: { requestsPerMinute: 5 },
    overage: null,
  },
  PRO: {
    name: 'Pro',
    price: 4900,
    priceId: null,
    limits: {
      apiCalls: 5000,
      routeComputations: 500,
      swarmExecutions: 50,
      mcpToolCalls: 1000,
    },
    rateLimit: { requestsPerMinute: 30 },
    overage: {
      apiCallRate: 2,
      routeRate: 5,
      swarmRate: 20,
      mcpRate: 3,
    },
  },
  ENTERPRISE: {
    name: 'Enterprise',
    price: 19900,
    priceId: null,
    limits: {
      apiCalls: 50000,
      routeComputations: 5000,
      swarmExecutions: 500,
      mcpToolCalls: 10000,
    },
    rateLimit: { requestsPerMinute: 100 },
    overage: {
      apiCallRate: 1,
      routeRate: 3,
      swarmRate: 10,
      mcpRate: 2,
    },
  },
} as const;

export type PlanId = Plan;

export function getPlan(planId: PlanId): PlanConfig {
  return PLANS[planId];
}
