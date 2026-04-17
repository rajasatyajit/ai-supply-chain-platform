'use client';

import { useEffect, useState } from 'react';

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

const LABELS: Record<string, string> = {
  apiCalls: 'API Calls',
  routeComputations: 'Route Computations',
  swarmExecutions: 'Swarm Executions',
  mcpToolCalls: 'MCP Tool Calls',
};

function UsageBar({ item, label }: { item: UsageItem; label: string }) {
  const pct = Math.min(item.percentage, 100);
  const isWarning = pct >= 80;
  const isDanger = pct >= 95;

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-gray-400">{label}</span>
        <span className={isDanger ? 'text-red-400' : isWarning ? 'text-yellow-400' : 'text-gray-300'}>
          {item.current.toLocaleString()} / {item.limit.toLocaleString()}
          {item.overage > 0 && (
            <span className="text-orange-400 ml-1">(+{item.overage} overage)</span>
          )}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-gray-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            isDanger ? 'bg-red-500' : isWarning ? 'bg-yellow-500' : 'bg-blue-500'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function UsagePanel() {
  const [data, setData] = useState<UsageSummary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/billing/usage')
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load usage');
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <div className="rounded-lg border border-gray-800 bg-gray-900/50 p-4">
        <p className="text-xs text-red-400">{error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-lg border border-gray-800 bg-gray-900/50 p-4 animate-pulse">
        <div className="h-4 bg-gray-800 rounded w-24 mb-3" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-6 bg-gray-800 rounded" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900/50 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-white">Usage</h3>
        <span className="text-xs px-2 py-0.5 rounded-full bg-blue-900/50 text-blue-300">
          {data.plan}
        </span>
      </div>
      {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((key) => (
        <UsageBar
          key={key}
          label={LABELS[key]}
          item={data.usage[key as keyof UsageSummary['usage']]}
        />
      ))}
    </div>
  );
}
