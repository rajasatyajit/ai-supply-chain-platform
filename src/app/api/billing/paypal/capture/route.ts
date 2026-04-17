import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth/config';
import { prisma } from '@/lib/db/client';
import { captureOrder } from '@/lib/billing/paypal';

const captureSchema = z.object({
  orderId: z.string().min(1),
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
    const parsed = captureSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { orderId } = parsed.data;
    const userId = session.user.id;

    // Verify the payment record belongs to this user
    const paymentRecord = await prisma.payment.findFirst({
      where: {
        providerOrderId: orderId,
        provider: 'PAYPAL',
        userId,
      },
    });

    if (!paymentRecord) {
      return NextResponse.json(
        { error: 'Payment record not found' },
        { status: 404 }
      );
    }

    if (paymentRecord.status === 'COMPLETED') {
      return NextResponse.json(
        { error: 'Payment already captured' },
        { status: 400 }
      );
    }

    // Capture the PayPal order server-side
    const captureResult = await captureOrder(orderId);

    if (captureResult.status !== 'COMPLETED') {
      await prisma.payment.update({
        where: { id: paymentRecord.id },
        data: { status: 'FAILED' },
      });

      return NextResponse.json(
        { error: 'Payment capture failed', status: captureResult.status },
        { status: 400 }
      );
    }

    // Update payment record
    await prisma.payment.update({
      where: { id: paymentRecord.id },
      data: {
        providerPaymentId: orderId,
        status: 'COMPLETED',
      },
    });

    // Parse the custom data to determine payment type
    const purchaseUnit = captureResult.purchaseUnits?.[0];
    const customData = purchaseUnit?.customId
      ? JSON.parse(purchaseUnit.customId)
      : null;

    if (customData?.type === 'subscription' && paymentRecord.plan) {
      const now = new Date();
      const periodEnd = new Date(now);
      periodEnd.setMonth(periodEnd.getMonth() + 1);

      await prisma.subscription.upsert({
        where: { userId },
        update: {
          plan: paymentRecord.plan,
          status: 'ACTIVE',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
        create: {
          userId,
          plan: paymentRecord.plan,
          status: 'ACTIVE',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
      });
    } else if (customData?.type === 'overage') {
      // Credit the overage calls
      const pendingOverage = await prisma.overagePayment.findFirst({
        where: {
          userId,
          status: 'PENDING',
        },
        orderBy: { createdAt: 'desc' },
      });

      if (pendingOverage) {
        await prisma.overagePayment.update({
          where: { id: pendingOverage.id },
          data: {
            paymentId: orderId,
            status: 'PAID',
          },
        });
      }
    }

    return NextResponse.json({
      status: 'captured',
      paymentId: paymentRecord.id,
    });
  } catch (error) {
    console.error('PayPal capture error:', error);
    return NextResponse.json(
      { error: 'Failed to capture payment' },
      { status: 500 }
    );
  }
}
