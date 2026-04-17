import {
  Client,
  Environment,
  OrdersController,
  CheckoutPaymentIntent,
} from '@paypal/paypal-server-sdk';
import { PLANS } from '@/lib/billing/plans';

const client = new Client({
  clientCredentialsAuthCredentials: {
    oAuthClientId: process.env.PAYPAL_CLIENT_ID!,
    oAuthClientSecret: process.env.PAYPAL_CLIENT_SECRET!,
  },
  environment:
    process.env.NODE_ENV === 'production'
      ? Environment.Production
      : Environment.Sandbox,
});

const ordersController = new OrdersController(client);

export { client, ordersController };

/**
 * Create a PayPal order for a subscription plan upgrade.
 * Returns the order object with an approval URL for the user.
 */
export async function createSubscriptionOrder(
  plan: 'PRO' | 'ENTERPRISE',
  userId: string
) {
  const planConfig = PLANS[plan];
  const amountStr = (planConfig.price / 100).toFixed(2);

  const { result } = await ordersController.createOrder({
    body: {
      intent: CheckoutPaymentIntent.Capture,
      purchaseUnits: [
        {
          amount: {
            currencyCode: 'USD',
            value: amountStr,
          },
          referenceId: `sub_${userId}_${Date.now()}`,
          description: `${planConfig.name} Plan Subscription`,
          customId: JSON.stringify({
            userId,
            plan,
            type: 'subscription',
          }),
        },
      ],
    },
    prefer: 'return=representation',
  });

  return result;
}

/**
 * Capture a PayPal order after user approval.
 */
export async function captureOrder(orderId: string) {
  const { result } = await ordersController.captureOrder({
    id: orderId,
    prefer: 'return=representation',
  });

  return result;
}

/**
 * Create a PayPal order for an overage payment (one-time charge).
 */
export async function createOverageOrder(
  userId: string,
  amount: number,
  description: string
) {
  const amountStr = (amount / 100).toFixed(2);

  const { result } = await ordersController.createOrder({
    body: {
      intent: CheckoutPaymentIntent.Capture,
      purchaseUnits: [
        {
          amount: {
            currencyCode: 'USD',
            value: amountStr,
          },
          referenceId: `ovg_${userId}_${Date.now()}`,
          description,
          customId: JSON.stringify({
            userId,
            type: 'overage',
          }),
        },
      ],
    },
    prefer: 'return=representation',
  });

  return result;
}

/**
 * Verify PayPal webhook signature by calling PayPal's verification endpoint.
 * Uses the REST API directly since the SDK does not expose webhook verification.
 */
export async function verifyWebhookSignature(
  headers: Record<string, string>,
  body: string,
  webhookId: string
): Promise<boolean> {
  const baseUrl =
    process.env.NODE_ENV === 'production'
      ? 'https://api-m.paypal.com'
      : 'https://api-m.sandbox.paypal.com';

  // Get an access token
  const tokenRes = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(
        `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`
      ).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  const tokenData = await tokenRes.json();

  // Verify the webhook
  const verifyRes = await fetch(
    `${baseUrl}/v1/notifications/verify-webhook-signature`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        auth_algo: headers['paypal-auth-algo'],
        cert_url: headers['paypal-cert-url'],
        transmission_id: headers['paypal-transmission-id'],
        transmission_sig: headers['paypal-transmission-sig'],
        transmission_time: headers['paypal-transmission-time'],
        webhook_id: webhookId,
        webhook_event: JSON.parse(body),
      }),
    }
  );

  const verifyData = await verifyRes.json();
  return verifyData.verification_status === 'SUCCESS';
}
