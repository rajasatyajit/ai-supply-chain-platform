import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { verifyWebhookSignature } from '@/lib/billing/paypal';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const headers: Record<string, string> = {};

    // Extract PayPal-specific headers for signature verification
    for (const key of [
      'paypal-auth-algo',
      'paypal-cert-url',
      'paypal-transmission-id',
      'paypal-transmission-sig',
      'paypal-transmission-time',
    ]) {
      const value = request.headers.get(key);
      if (value) headers[key] = value;
    }

    const webhookId = process.env.PAYPAL_WEBHOOK_ID;

    if (!webhookId) {
      console.error('PAYPAL_WEBHOOK_ID is not configured');
      return NextResponse.json(
        { error: 'Webhook not configured' },
        { status: 500 }
      );
    }

    // Server-side webhook verification
    const isValid = await verifyWebhookSignature(headers, rawBody, webhookId);

    if (!isValid) {
      return NextResponse.json(
        { error: 'Invalid webhook signature' },
        { status: 400 }
      );
    }

    const event = JSON.parse(rawBody);
    const eventType: string = event.event_type;

    if (
      eventType === 'CHECKOUT.ORDER.APPROVED' ||
      eventType === 'PAYMENT.CAPTURE.COMPLETED'
    ) {
      await handlePaymentCompleted(event.resource);
    }

    return NextResponse.json({ status: 'ok' });
  } catch (error) {
    console.error('PayPal webhook error:', error);
    return NextResponse.json({ status: 'ok' });
  }
}

async function handlePaymentCompleted(resource: {
  id: string;
  purchase_units?: Array<{
    custom_id?: string;
    reference_id?: string;
  }>;
}) {
  const orderId = resource.id;
  const purchaseUnit = resource.purchase_units?.[0];
  const customData = purchaseUnit?.custom_id
    ? JSON.parse(purchaseUnit.custom_id)
    : null;

  if (!customData) {
    console.error(`No custom data found in PayPal order ${orderId}`);
    return;
  }

  const existingPayment = await prisma.payment.findFirst({
    where: { providerOrderId: orderId, provider: 'PAYPAL' },
  });

  if (!existingPayment) {
    console.error(`No payment record found for PayPal order ${orderId}`);
    return;
  }

  await prisma.payment.update({
    where: { id: existingPayment.id },
    data: {
      providerPaymentId: orderId,
      status: 'COMPLETED',
    },
  });

  if (customData.type === 'overage') {
    await handleOveragePayment(existingPayment.userId, orderId);
  } else if (customData.type === 'subscription') {
    await activateSubscription(
      existingPayment.userId,
      customData.plan as 'PRO' | 'ENTERPRISE'
    );
  }
}

async function handleOveragePayment(userId: string, paymentId: string) {
  // Find the most recent pending overage for this user and mark it paid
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
