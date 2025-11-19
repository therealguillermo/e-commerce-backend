import { OpenAPIHono } from '@hono/zod-openapi';
import { createDb } from '../../lib/database/db';
import { orders } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { getStripeService } from '../services/stripe-service';
import { decreaseInventory, restoreInventory } from '../../orders/helpers/inventory-helpers';
import Stripe from 'stripe';

const app = new OpenAPIHono();

// Store processed webhook event IDs to prevent duplicate processing
// In production, use a database table or Redis for this
const processedEvents = new Set<string>();

// Route: POST /api/webhooks/stripe
app.post('/stripe', async (c) => {
  try {
    const signature = c.req.header('stripe-signature');

    if (!signature) {
      return c.json({ error: 'Missing stripe-signature header' }, 400);
    }

    const webhookSecret = c.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error('STRIPE_WEBHOOK_SECRET environment variable is not set');
      return c.json({ error: 'Webhook secret not configured' }, 500);
    }

    // Get raw body for signature verification
    const rawBody = await c.req.text();
    const stripeService = getStripeService(c.env);

    // Verify webhook signature
    let event: Stripe.Event;
    try {
      event = stripeService.verifyWebhookSignature(rawBody, signature, webhookSecret);
    } catch (error) {
      console.error('Webhook signature verification failed:', error);
      return c.json({ error: 'Invalid signature' }, 400);
    }

    // Check for duplicate events (idempotency)
    if (processedEvents.has(event.id)) {
      console.log(`Webhook event ${event.id} already processed, skipping`);
      return c.json({ received: true, message: 'Event already processed' });
    }

    // Process the event
    await handleWebhookEvent(event, c.env);

    // Mark event as processed
    processedEvents.add(event.id);

    return c.json({ received: true });
  } catch (error) {
    console.error('Error processing webhook:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

/**
 * Handle Stripe webhook events
 */
async function handleWebhookEvent(event: Stripe.Event, env: any): Promise<void> {
  const db = createDb(env);

  switch (event.type) {
    case 'payment_intent.succeeded': {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      await handlePaymentIntentSucceeded(paymentIntent, db);
      break;
    }

    case 'payment_intent.payment_failed': {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      await handlePaymentIntentFailed(paymentIntent, db);
      break;
    }

    case 'charge.refunded': {
      const charge = event.data.object as Stripe.Charge;
      await handleChargeRefunded(charge, db);
      break;
    }

    case 'payment_intent.canceled': {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      await handlePaymentIntentCanceled(paymentIntent, db);
      break;
    }

    default:
      console.log(`Unhandled event type: ${event.type}`);
  }
}

/**
 * Handle payment_intent.succeeded event
 */
async function handlePaymentIntentSucceeded(
  paymentIntent: Stripe.PaymentIntent,
  db: ReturnType<typeof createDb>
): Promise<void> {
  const orderId = paymentIntent.metadata.orderId;

  if (!orderId) {
    console.error('PaymentIntent missing orderId in metadata:', paymentIntent.id);
    return;
  }

  // Fetch order
  const orderRecords = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

  if (orderRecords.length === 0 || !orderRecords[0]) {
    console.error('Order not found for payment intent:', paymentIntent.id, 'orderId:', orderId);
    return;
  }

  const order = orderRecords[0];

  // Verify payment intent ID matches
  if (order.stripePaymentIntentId !== paymentIntent.id) {
    console.error(
      'Payment intent ID mismatch:',
      paymentIntent.id,
      'expected:',
      order.stripePaymentIntentId
    );
    return;
  }

  // Verify amount matches
  if (order.totalCents !== paymentIntent.amount) {
    console.error(
      'Payment amount mismatch:',
      paymentIntent.amount,
      'expected:',
      order.totalCents
    );
    // Still process, but log the discrepancy
  }

  const now = Math.floor(Date.now() / 1000);

  // Update order status
  await db
    .update(orders)
    .set({
      paymentStatus: 'succeeded',
      status: 'processing',
      updatedAt: now,
    })
    .where(eq(orders.id, orderId));

  // Note: Inventory is now deducted on order creation, not on payment success
  // This prevents double deduction. If you need to deduct on payment success instead,
  // remove the deduction from order creation and uncomment the line below:
  // await decreaseInventory(orderId, order.tenantId, order.siteId, db);

  console.log(`Order ${orderId} payment succeeded`);
}

/**
 * Handle payment_intent.payment_failed event
 */
async function handlePaymentIntentFailed(
  paymentIntent: Stripe.PaymentIntent,
  db: ReturnType<typeof createDb>
): Promise<void> {
  const orderId = paymentIntent.metadata.orderId;

  if (!orderId) {
    console.error('PaymentIntent missing orderId in metadata:', paymentIntent.id);
    return;
  }

  // Fetch order
  const orderRecords = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

  if (orderRecords.length === 0 || !orderRecords[0]) {
    console.error('Order not found for payment intent:', paymentIntent.id);
    return;
  }

  const order = orderRecords[0];

  // Verify payment intent ID matches
  if (order.stripePaymentIntentId !== paymentIntent.id) {
    return;
  }

  const now = Math.floor(Date.now() / 1000);

  // Update order payment status (keep order status as pending to allow retry)
  await db
    .update(orders)
    .set({
      paymentStatus: 'failed',
      updatedAt: now,
    })
    .where(eq(orders.id, orderId));

  console.log(`Order ${orderId} payment failed`);
}

/**
 * Handle charge.refunded event
 */
async function handleChargeRefunded(
  charge: Stripe.Charge,
  db: ReturnType<typeof createDb>
): Promise<void> {
  // Find order by payment intent ID
  const paymentIntentId = charge.payment_intent as string;

  if (!paymentIntentId) {
    console.error('Charge missing payment_intent:', charge.id);
    return;
  }

  // Fetch order
  const orderRecords = await db
    .select()
    .from(orders)
    .where(eq(orders.stripePaymentIntentId, paymentIntentId))
    .limit(1);

  if (orderRecords.length === 0 || !orderRecords[0]) {
    console.error('Order not found for charge:', charge.id);
    return;
  }

  const order = orderRecords[0];
  const now = Math.floor(Date.now() / 1000);

  // Update order status
  await db
    .update(orders)
    .set({
      paymentStatus: 'refunded',
      status: 'refunded',
      updatedAt: now,
    })
    .where(eq(orders.id, order.id));

  // Restore inventory
  await restoreInventory(order.id, order.tenantId, order.siteId, db);

  console.log(`Order ${order.id} refunded, inventory restored`);
}

/**
 * Handle payment_intent.canceled event
 */
async function handlePaymentIntentCanceled(
  paymentIntent: Stripe.PaymentIntent,
  db: ReturnType<typeof createDb>
): Promise<void> {
  const orderId = paymentIntent.metadata.orderId;

  if (!orderId) {
    console.error('PaymentIntent missing orderId in metadata:', paymentIntent.id);
    return;
  }

  // Fetch order
  const orderRecords = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

  if (orderRecords.length === 0 || !orderRecords[0]) {
    console.error('Order not found for payment intent:', paymentIntent.id);
    return;
  }

  const order = orderRecords[0];

  // Verify payment intent ID matches
  if (order.stripePaymentIntentId !== paymentIntent.id) {
    return;
  }

  const now = Math.floor(Date.now() / 1000);

  // Update order payment status (keep order status as pending)
  await db
    .update(orders)
    .set({
      paymentStatus: 'failed',
      updatedAt: now,
    })
    .where(eq(orders.id, orderId));

  console.log(`Order ${orderId} payment intent canceled`);
}

export { app as webhooks };

