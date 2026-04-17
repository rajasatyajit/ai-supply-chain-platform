'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';

const PLANS = [
  {
    id: 'FREE',
    name: 'Free',
    price: '$0',
    period: 'forever',
    features: [
      '100 API calls/month',
      '10 route computations/month',
      '20 MCP tool calls/month',
      '5 requests/min rate limit',
      'Community support',
    ],
    limitations: ['No swarm executions', 'No overage option'],
    cta: 'Current plan',
    highlighted: false,
  },
  {
    id: 'PRO',
    name: 'Pro',
    price: '$49',
    period: '/month',
    features: [
      '5,000 API calls/month',
      '500 route computations/month',
      '50 swarm executions/month',
      '1,000 MCP tool calls/month',
      '30 requests/min rate limit',
      'Overage at $0.02/call',
      'Email support',
    ],
    limitations: [],
    cta: 'Upgrade to Pro',
    highlighted: true,
  },
  {
    id: 'ENTERPRISE',
    name: 'Enterprise',
    price: '$199',
    period: '/month',
    features: [
      '50,000 API calls/month',
      '5,000 route computations/month',
      '500 swarm executions/month',
      '10,000 MCP tool calls/month',
      '100 requests/min rate limit',
      'Overage at $0.01/call',
      'Priority support',
    ],
    limitations: [],
    cta: 'Upgrade to Enterprise',
    highlighted: false,
  },
];

export default function PricingPage() {
  const router = useRouter();

  function handleSelect(planId: string) {
    if (planId === 'FREE') return;
    router.push(`/checkout?plan=${planId}`);
  }

  return (
    <div className="min-h-screen bg-gray-950 py-16 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-12">
          <h1 className="text-3xl font-bold text-white">Choose your plan</h1>
          <p className="mt-2 text-gray-400">
            Scale your supply chain intelligence with the right tier
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {PLANS.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-xl border p-6 flex flex-col ${
                plan.highlighted
                  ? 'border-blue-500 bg-gray-900/80 ring-1 ring-blue-500/30'
                  : 'border-gray-800 bg-gray-900/50'
              }`}
            >
              {plan.highlighted && (
                <div className="text-xs font-medium text-blue-400 mb-2">Most popular</div>
              )}
              <h2 className="text-lg font-semibold text-white">{plan.name}</h2>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-3xl font-bold text-white">{plan.price}</span>
                <span className="text-sm text-gray-400">{plan.period}</span>
              </div>

              <ul className="mt-6 space-y-2 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-gray-300">
                    <span className="text-green-500 mt-0.5">&#10003;</span>
                    {f}
                  </li>
                ))}
                {plan.limitations.map((l) => (
                  <li key={l} className="flex items-start gap-2 text-sm text-gray-500">
                    <span className="mt-0.5">&#10007;</span>
                    {l}
                  </li>
                ))}
              </ul>

              <button
                onClick={() => handleSelect(plan.id)}
                disabled={plan.id === 'FREE'}
                className={`mt-6 w-full rounded-md px-4 py-2 text-sm font-medium transition ${
                  plan.highlighted
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : plan.id === 'FREE'
                      ? 'bg-gray-800 text-gray-500 cursor-default'
                      : 'bg-gray-800 text-white hover:bg-gray-700'
                }`}
              >
                {plan.cta}
              </button>
            </div>
          ))}
        </div>

        <div className="mt-8 text-center">
          <Link href="/dashboard" className="text-sm text-gray-400 hover:text-gray-300">
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
