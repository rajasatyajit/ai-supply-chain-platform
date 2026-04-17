'use client';

import { Suspense, useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Script from 'next/script';

type PaymentProvider = 'razorpay' | 'paypal';

const PLAN_LABELS: Record<string, string> = {
  PRO: 'Pro — $49/mo',
  ENTERPRISE: 'Enterprise — $199/mo',
};

export default function CheckoutPage() {
  return (
    <Suspense>
      <CheckoutForm />
    </Suspense>
  );
}

function CheckoutForm() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const plan = searchParams.get('plan');
  const type = searchParams.get('type'); // 'overage' or null
  const isOverage = type === 'overage';

  const [provider, setProvider] = useState<PaymentProvider>('razorpay');
  const [overageAmount, setOverageAmount] = useState(100);
  const [overageType, setOverageType] = useState('API');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleCheckout() {
    setLoading(true);
    setError('');

    try {
      if (isOverage) {
        const res = await fetch('/api/billing/overage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            callType: overageType,
            quantity: overageAmount,
            provider,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Failed to create overage payment');

        if (provider === 'razorpay' && data.orderId) {
          openRazorpay(data.orderId, data.amount, data.keyId);
        } else if (provider === 'paypal' && data.approvalUrl) {
          window.location.href = data.approvalUrl;
        }
      } else {
        const res = await fetch('/api/billing/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan, provider }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Failed to create checkout');

        if (provider === 'razorpay' && data.orderId) {
          openRazorpay(data.orderId, data.amount, data.keyId);
        } else if (provider === 'paypal' && data.approvalUrl) {
          window.location.href = data.approvalUrl;
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Checkout failed');
    } finally {
      setLoading(false);
    }
  }

  function openRazorpay(orderId: string, amount: number, keyId: string) {
    const options = {
      key: keyId,
      amount,
      currency: 'USD',
      name: 'Supply Chain Intelligence',
      description: isOverage ? `Overage: ${overageAmount} ${overageType} calls` : `Plan: ${plan}`,
      order_id: orderId,
      handler: function (response: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) {
        // Webhook handles verification server-side
        router.push('/dashboard?payment=success');
      },
      theme: { color: '#2563eb' },
    };

    const rzp = new (window as unknown as { Razorpay: new (opts: typeof options) => { open: () => void } }).Razorpay(options);
    rzp.open();
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center px-4">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-white">
            {isOverage ? 'Buy overage credits' : 'Checkout'}
          </h1>
          {plan && PLAN_LABELS[plan] && (
            <p className="mt-1 text-sm text-gray-400">{PLAN_LABELS[plan]}</p>
          )}
        </div>

        <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-6 space-y-4">
          {isOverage && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Call type
                </label>
                <select
                  value={overageType}
                  onChange={(e) => setOverageType(e.target.value)}
                  className="w-full rounded-md border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white"
                >
                  <option value="API">API Calls ($0.02/call)</option>
                  <option value="ROUTE">Route Computations ($0.05/call)</option>
                  <option value="SWARM">Swarm Executions ($0.20/call)</option>
                  <option value="MCP">MCP Tool Calls ($0.03/call)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min={10}
                  max={10000}
                  value={overageAmount}
                  onChange={(e) => setOverageAmount(parseInt(e.target.value) || 10)}
                  className="w-full rounded-md border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Payment method
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setProvider('razorpay')}
                className={`rounded-md border px-4 py-3 text-sm font-medium transition ${
                  provider === 'razorpay'
                    ? 'border-blue-500 bg-blue-900/30 text-blue-300'
                    : 'border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-600'
                }`}
              >
                Razorpay
              </button>
              <button
                onClick={() => setProvider('paypal')}
                className={`rounded-md border px-4 py-3 text-sm font-medium transition ${
                  provider === 'paypal'
                    ? 'border-blue-500 bg-blue-900/30 text-blue-300'
                    : 'border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-600'
                }`}
              >
                PayPal
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-red-900/50 border border-red-800 p-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <button
            onClick={handleCheckout}
            disabled={loading || (!isOverage && !plan)}
            className="w-full rounded-md bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Processing...' : 'Pay now'}
          </button>
        </div>

        <div className="text-center">
          <Link href="/dashboard" className="text-sm text-gray-400 hover:text-gray-300">
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
