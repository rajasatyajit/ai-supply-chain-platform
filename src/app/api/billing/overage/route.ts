import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth/config';
import { prisma } from '@/lib/db/client';
import { PLANS } from '@/lib/billing/plans';
import { createOverageOrder as createRazorpayOverage } from '@/lib/billing/razorpay';
import { createOverageOrder as createPaypalOverage } from '@/lib/billing/paypal';

const overageSchema = z.object({
  callType: z.enum(['API', 'ROUTE', 'SWARM', 'MCP']),
  quantity: z.number().int().positive(),
  provider: z.enum(['razorpay', 'paypal']),
});

const CALL_TYPE_RATE_MAP = {
  API: 'apiCallRate',
  ROUTE: 'routeRate',
  SWARM: 'swarmRate',
  MCP: 'mcpRate',
} as const;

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
    const parsed = overageSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { callType, quantity, provider } = parsed.data;
    const userId = session.user.id;

    // Verify user has an active paid subscription
    const subscription = await prisma.subscription.findUnique({
      where: { userId },
    });

    if (!subscription || subscription.plan === 'FREE') {
      return NextResponse.json(
        { error: 'Overage payments are only available for PRO and ENTERPRISE plans' },
        { status: 403 }
      );
    }

    if (subscription.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: 'Your subscription is not active' },
        { status: 403 }
      );
    }

    const planConfig = PLANS[subscription.plan];

    if (!planConfig.overage) {
      return NextResponse.json(
        { error: 'Overage not available for your plan' },
        { status: 400 }
      );
    }

    const rateKey = CALL_TYPE_RATE_MAP[callType];
    const ratePerCall = planConfig.overage[rateKey]; // cents per call
    const totalAmount = ratePerCall * quantity;

    if (totalAmount <= 0) {
      return NextResponse.json(
        { error: 'Invalid overage amount' },
        { status: 400 }
      );
    }

    const description = `Overage: ${quantity} ${callType} calls`;

    if (provider === 'razorpay') {
      const order = await createRazorpayOverage(
        userId,
        totalAmount,
        callType,
        quantity
      );

      // Create pending payment record
      await prisma.payment.create({
        data: {
          userId,
          amount: totalAmount,
          currency: 'USD',
          provider: 'RAZORPAY',
          providerOrderId: order.id,
          providerPaymentId: `pending_${order.id}`,
          status: 'PENDING',
          description,
          metadata: { type: 'overage', callType, quantity },
        },
      });

      // Create pending overage record
      await prisma.overagePayment.create({
        data: {
          userId,
          amount: totalAmount,
          callsPurchased: quantity,
          callType,
          status: 'PENDING',
        },
      });

      return NextResponse.json({
        provider: 'razorpay',
        orderId: order.id,
        amount: totalAmount,
        currency: 'USD',
        keyId: process.env.RAZORPAY_KEY_ID,
        description,
      });
    }

    // PayPal
    const order = await createPaypalOverage(userId, totalAmount, description);

    await prisma.payment.create({
      data: {
        userId,
        amount: totalAmount,
        currency: 'USD',
        provider: 'PAYPAL',
        providerOrderId: order.id,
        providerPaymentId: `pending_${order.id}`,
        status: 'PENDING',
        description,
        metadata: { type: 'overage', callType, quantity },
      },
    });

    await prisma.overagePayment.create({
      data: {
        userId,
        amount: totalAmount,
        callsPurchased: quantity,
        callType,
        status: 'PENDING',
      },
    });

    const approvalLink = order.links?.find(
      (link: { rel?: string }) => link.rel === 'approve'
    );

    return NextResponse.json({
      provider: 'paypal',
      orderId: order.id,
      amount: totalAmount,
      currency: 'USD',
      approvalUrl: approvalLink?.href ?? null,
      description,
    });
  } catch (error) {
    console.error('Overage payment error:', error);
    return NextResponse.json(
      { error: 'Failed to create overage payment' },
      { status: 500 }
    );
  }
}
