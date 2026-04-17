'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface UsageItem {
  current: number;
  limit: number;
  percentage: number;
  overage: number;
}

interface UsageSummary {
  plan: string;
  usage: {
    apiCalls: UsageItem;
    routeComputations: UsageItem;
    swarmExecutions: UsageItem;
    mcpToolCalls: UsageItem;
  };
}

const PLAN_PRICES: Record<string, string> = {
  FREE: '$0/mo',
  PRO: '$49/mo',
  ENTERPRISE: '$199/mo',
};

export function BillingPanel() {
  const [data, setData] = useState<UsageSummary | null>(null);

  useEffect(() => {
    fetch('/api/billing/usage')
      .then((r) => r.ok ? r.json() : null)
      .then(setData)
      .catch(() => {});
  }, []);

  const plan = data?.plan ?? 'FREE';
  const hasOverage = data
    ? Object.values(data.usage).some((u) => u.overage > 0)
    : false;
  const isNearLimit = data
    ? Object.values(data.usage).some((u) => u.percentage >= 80)
    : false;

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900/50 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-white">Billing</h3>
        <span className="text-xs text-gray-400">{PLAN_PRICES[plan]}</span>
      </div>

      {hasOverage && (
        <div className="rounded-md bg-orange-900/30 border border-orange-800/50 p-2 text-xs text-orange-300">
          You have overage usage.{' '}
          <Link href="/checkout?type=overage" className="underline hover:text-orange-200">
            Pay now
          </Link>{' '}
          to continue without interruption.
        </div>
      )}

      {isNearLimit && !hasOverage && (
        <div className="rounded-md bg-yellow-900/30 border border-yellow-800/50 p-2 text-xs text-yellow-300">
          Approaching usage limits.{' '}
          <Link href="/pricing" className="underline hover:text-yellow-200">
            Upgrade plan
          </Link>
        </div>
      )}

      <div className="flex gap-2">
        {plan !== 'ENTERPRISE' && (
          <Link
            href="/pricing"
            className="flex-1 text-center rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            {plan === 'FREE' ? 'Upgrade' : 'Change plan'}
          </Link>
        )}
        <Link
          href="/checkout?type=overage"
          className="flex-1 text-center rounded-md border border-gray-700 px-3 py-1.5 text-xs font-medium text-gray-300 hover:bg-gray-800"
        >
          Buy overage
        </Link>
      </div>
    </div>
  );
}
