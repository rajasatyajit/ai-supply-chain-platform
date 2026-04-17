import Razorpay from 'razorpay';
import crypto from 'crypto';
import { PLANS } from '@/lib/billing/plans';

let _razorpay: Razorpay | null = null;

function getRazorpay(): Razorpay {
  if (!_razorpay) {
    _razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID!,
      key_secret: process.env.RAZORPAY_KEY_SECRET!,
    });
  }
  return _razorpay;
}

/**
 * Create a Razorpay order for a subscription plan upgrade.
 */
export async function createSubscriptionOrder(
  plan: 'PRO' | 'ENTERPRISE',
  userId: string
) {
  const planConfig = PLANS[plan];

  const order = await getRazorpay().orders.create({
    amount: planConfig.price,
    currency: 'USD',
    receipt: `s_${userId.slice(-12)}_${Date.now()}`,
    notes: {
      userId,
      plan,
      type: 'subscription',
    },
  });

  return order;
}

/**
 * Create a Razorpay order for an overage payment (one-time charge).
 */
export async function createOverageOrder(
  userId: string,
  amount: number,
  callType: string,
  callCount: number
) {
  const order = await getRazorpay().orders.create({
    amount,
    currency: 'USD',
    receipt: `o_${userId.slice(-12)}_${Date.now()}`,
    notes: {
      userId,
      callType,
      callCount: String(callCount),
      type: 'overage',
    },
  });

  return order;
}

/**
 * Verify Razorpay payment signature using HMAC SHA256.
 * This MUST be called server-side before trusting any payment callback.
 */
export function verifyPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  const body = `${orderId}|${paymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
    .update(body)
    .digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(expectedSignature),
    Buffer.from(signature)
  );
}

/**
 * Verify Razorpay webhook signature.
 */
export function verifyWebhookSignature(
  body: string,
  signature: string
): boolean {
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
    .update(body)
    .digest('hex');

  try {
    return crypto.timingSafeEqual(
      Buffer.from(expectedSignature),
      Buffer.from(signature)
    );
  } catch {
    return false;
  }
}
