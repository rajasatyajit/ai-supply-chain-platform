import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { verifyWebhookSignature } from '@/lib/billing/razorpay';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature');

    if (!signature) {
      return NextResponse.json(
        { error: 'Missing signature' },
        { status: 400 }
      );
    }

    // Server-side signature verification - never trust client callbacks
    if (!verifyWebhookSignature(rawBody, signature)) {
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 400 }
      );
    }

    const event = JSON.parse(rawBody);
    const eventType: string = event.event;

    if (eventType === 'payment.captured') {
      await handlePaymentCaptured(event.payload.payment.entity);
    } else if (eventType === 'payment.failed') {
      await handlePaymentFailed(event.payload.payment.entity);
    }

    // Always return 200 to prevent Razorpay from retrying
    return NextResponse.json({ status: 'ok' });
  } catch (error) {
    console.error('Razorpay webhook error:', error);
    // Return 200 even on processing errors to avoid infinite retries.
    // Errors are logged for manual investigation.
    return NextResponse.json({ status: 'ok' });
  }
}

async function handlePaymentCaptured(payment: {
  id: string;
  order_id: string;
  amount: number;
  notes?: Record<string, string>;
}) {
  const orderId = payment.order_id;
  const notes = payment.notes ?? {};

  // Update the pending payment record
  const existingPayment = await prisma.payment.findFirst({
    where: { providerOrderId: orderId, provider: 'RAZORPAY' },
  });

  if (!existingPayment) {
    console.error(`No payment record found for Razorpay order ${orderId}`);
    return;
  }

  // Update payment with actual provider payment ID
  await prisma.payment.update({
    where: { id: existingPayment.id },
    data: {
      providerPaymentId: payment.id,
      status: 'COMPLETED',
    },
  });

  if (notes.type === 'overage') {
    await handleOveragePayment(existingPayment.userId, payment.id, notes);
  } else if (notes.type === 'subscription') {
    await activateSubscription(
      existingPayment.userId,
      notes.plan as 'PRO' | 'ENTERPRISE'
    );
  }
}

async function handlePaymentFailed(payment: {
  id: string;
  order_id: string;
}) {
  const existingPayment = await prisma.payment.findFirst({
    where: { providerOrderId: payment.order_id, provider: 'RAZORPAY' },
  });

  if (!existingPayment) return;

  await prisma.payment.update({
    where: { id: existingPayment.id },
    data: {
      providerPaymentId: payment.id,
      status: 'FAILED',
    },
  });
}

async function handleOveragePayment(
  userId: string,
  paymentId: string,
  notes: Record<string, string>
) {
  const callType = notes.callType as 'API' | 'ROUTE' | 'SWARM' | 'MCP';
  const callCount = parseInt(notes.callCount, 10);

  // Find the pending overage record for this user and mark it paid
  const pendingOverage = await prisma.overagePayment.findFirst({
    where: {
      userId,
      callType,
      status: 'PENDING',
    },
    orderBy: { createdAt: 'desc' },
  });

  if (pendingOverage) {
    await prisma.overagePayment.update({
      where: { id: pendingOverage.id },
      data: {
        paymentId,
        status: 'PAID',
      },
    });
  }
}

async function activateSubscription(
  userId: string,
  plan: 'PRO' | 'ENTERPRISE'
) {
  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + 1);

  await prisma.subscription.upsert({
    where: { userId },
    update: {
      plan,
      status: 'ACTIVE',
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    },
    create: {
      userId,
      plan,
      status: 'ACTIVE',
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    },
  });
}
