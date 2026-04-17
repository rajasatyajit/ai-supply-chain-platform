import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth/config';
import { prisma } from '@/lib/db/client';
import { PLANS } from '@/lib/billing/plans';
import {
  createSubscriptionOrder as createRazorpayOrder,
} from '@/lib/billing/razorpay';
import {
  createSubscriptionOrder as createPaypalOrder,
} from '@/lib/billing/paypal';

const checkoutSchema = z.object({
  plan: z.enum(['PRO', 'ENTERPRISE']),
  provider: z.enum(['razorpay', 'paypal']),
});

export async function POST(request: Request) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = checkoutSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { plan, provider } = parsed.data;
    const userId = session.user.id;
    const planConfig = PLANS[plan];

    // Check if user already has an active subscription at this level or higher
    const existingSub = await prisma.subscription.findUnique({
      where: { userId },
    });

    if (existingSub && existingSub.plan === plan && existingSub.status === 'ACTIVE') {
      return NextResponse.json(
        { error: 'You already have an active subscription for this plan' },
        { status: 400 }
      );
    }

    if (provider === 'razorpay') {
      const order = await createRazorpayOrder(plan, userId);

      // Record pending payment
      await prisma.payment.create({
        data: {
          userId,
          amount: planConfig.price,
          currency: 'USD',
          provider: 'RAZORPAY',
          providerOrderId: order.id,
          providerPaymentId: `pending_${order.id}`,
          status: 'PENDING',
          plan,
          description: `${planConfig.name} Plan Subscription`,
          metadata: { razorpayOrderId: order.id },
        },
      });

      return NextResponse.json({
        provider: 'razorpay',
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: process.env.RAZORPAY_KEY_ID,
      });
    }

    // PayPal
    const order = await createPaypalOrder(plan, userId);

    await prisma.payment.create({
      data: {
        userId,
        amount: planConfig.price,
        currency: 'USD',
        provider: 'PAYPAL',
        providerOrderId: order.id,
        providerPaymentId: `pending_${order.id}`,
        status: 'PENDING',
        plan,
        description: `${planConfig.name} Plan Subscription`,
        metadata: { paypalOrderId: order.id },
      },
    });

    // Find the approval URL from the order links
    const approvalLink = order.links?.find(
      (link: { rel?: string }) => link.rel === 'approve'
    );

    return NextResponse.json({
      provider: 'paypal',
      orderId: order.id,
      approvalUrl: approvalLink?.href ?? null,
    });
  } catch (error) {
    console.error('Checkout error:', error);
    return NextResponse.json(
      { error: 'Failed to create checkout session' },
      { status: 500 }
    );
  }
}
