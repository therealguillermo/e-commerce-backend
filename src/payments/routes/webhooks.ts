import { OpenAPIHono } from '@hono/zod-openapi';
import { createDb } from '../../lib/database/db';
import { orders, processedWebhookEvents } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { getStripeService } from '../services/stripe-service';
import { decreaseInventory, restoreInventory } from '../../orders/helpers/inventory-helpers';
// Import Stripe - esbuild will resolve to worker build via package.json exports
// The build script uses --conditions=worker to select the correct build
import Stripe from 'stripe';
import { calculateStripeFee } from '../../orders/helpers/tax-helpers';

const app = new OpenAPIHono();

// Route: POST /api/webhooks/stripe
app.post('/stripe', async (c) => {
  try {
    const signature = c.req.header('stripe-signature');

    if (!signature) {
      console.error('[WEBHOOK] Missing stripe-signature header');
      return c.json({ error: 'Missing stripe-signature header' }, 400);
    }

    const webhookSecret = c.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error('[WEBHOOK] STRIPE_WEBHOOK_SECRET environment variable is not set');
      return c.json({ error: 'Webhook secret not configured' }, 500);
    }

    // Get raw body for signature verification
    // Note: In Hono, c.req.text() returns the raw body as string, which works for Stripe signature verification
    const rawBody = await c.req.text();
    const stripeService = getStripeService(c.env);

    // Verify webhook signature using async method with web crypto (prevents hanging in Workers)
    let event: Stripe.Event;
    try {
      event = await stripeService.verifyWebhookSignature(rawBody, signature, webhookSecret);
      console.log(`[WEBHOOK] Verified event: ${event.id}, type: ${event.type}`);
    } catch (error) {
      console.error('[WEBHOOK] Signature verification failed:', error);
      return c.json({ error: 'Invalid signature' }, 400);
    }

    // Check for duplicate events (idempotency) using D1 database
    const db = createDb(c.env);
    const existingEvent = await db
      .select()
      .from(processedWebhookEvents)
      .where(eq(processedWebhookEvents.eventId, event.id))
      .limit(1);

    if (existingEvent.length > 0 && existingEvent[0]) {
      console.log(`[WEBHOOK] Event ${event.id} already processed at ${existingEvent[0].processedAt}, skipping`);
      return c.json({ received: true, message: 'Event already processed' });
    }

    // Process the event
    try {
      await handleWebhookEvent(event, c.env);
      console.log(`[WEBHOOK] Successfully processed event: ${event.id}`);
    } catch (error) {
      console.error(`[WEBHOOK] Error processing event ${event.id}:`, error);
      // Don't mark as processed if there was an error - allow retry
      throw error;
    }

    // Mark event as processed in database (only after successful processing)
    try {
      await db.insert(processedWebhookEvents).values({
        eventId: event.id,
        processedAt: Math.floor(Date.now() / 1000),
      });
      console.log(`[WEBHOOK] Event ${event.id} marked as processed in database`);
    } catch (insertError) {
      // If insert fails (e.g., race condition), log but don't fail the webhook
      // The next time this event is received, it will be caught by the duplicate check
      console.error(`[WEBHOOK] Error inserting processed event ${event.id}:`, insertError);
    }

    return c.json({ received: true });
  } catch (error) {
    console.error('[WEBHOOK] Error processing webhook:', error);
    // Return 500 so Stripe will retry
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
    console.error('[WEBHOOK] PaymentIntent missing orderId in metadata:', paymentIntent.id);
    throw new Error(`PaymentIntent ${paymentIntent.id} missing orderId in metadata`);
  }

  // Fetch order
  const orderRecords = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

  if (orderRecords.length === 0 || !orderRecords[0]) {
    console.error('[WEBHOOK] Order not found for payment intent:', paymentIntent.id, 'orderId:', orderId);
    throw new Error(`Order ${orderId} not found for payment intent ${paymentIntent.id}`);
  }

  const order = orderRecords[0];

  // Verify payment intent ID matches
  if (order.stripePaymentIntentId !== paymentIntent.id) {
    console.error(
      '[WEBHOOK] Payment intent ID mismatch:',
      paymentIntent.id,
      'expected:',
      order.stripePaymentIntentId
    );
    throw new Error(`Payment intent ID mismatch for order ${orderId}`);
  }

  // Check if Stripe Tax was used (automatic_tax enabled)
  const usedStripeTax = paymentIntent.automatic_tax?.enabled === true;
  let taxCentsFromStripe: number | null = null;
  
  if (usedStripeTax && paymentIntent.amount_details?.tax_amount) {
    // Extract tax amount from Stripe Tax
    taxCentsFromStripe = paymentIntent.amount_details.tax_amount;
    console.log(`[WEBHOOK] Stripe Tax was used, tax amount: ${taxCentsFromStripe} cents`);
  }
  
  // Verify amount matches
  // If using Stripe Tax: PaymentIntent amount includes tax automatically
  // If customer pays Stripe fee: PaymentIntent amount = base + fee + tax (if Stripe Tax)
  // If tenant absorbs fee: PaymentIntent amount = base + tax (if Stripe Tax) or order.totalCents (manual tax)
  // Note: Amount verification is complex with Stripe Tax, so we'll be lenient
  if (!usedStripeTax) {
    const expectedPaymentAmount = order.stripeFeeCents 
      ? order.totalCents + order.stripeFeeCents 
      : order.totalCents;
    
    if (expectedPaymentAmount !== paymentIntent.amount) {
      console.error(
        '[WEBHOOK] Payment amount mismatch:',
        paymentIntent.amount,
        'expected:',
        expectedPaymentAmount,
        '(order total:',
        order.totalCents,
        ', fee:',
        order.stripeFeeCents,
        ')'
      );
      // Still process, but log the discrepancy
    }
  } else {
    console.log(`[WEBHOOK] Stripe Tax enabled, PaymentIntent amount: ${paymentIntent.amount} cents (includes tax)`);
  }

  // Calculate and capture Stripe fees
  // Stripe fees: 2.9% + $0.30 per transaction
  // If customer already paid the fee (stripeFeeCents is set), use that value
  // If tenant absorbs the fee (stripeFeeCents is null), calculate from order total
  let stripeFeeCents: number | null = order.stripeFeeCents;
  
  if (stripeFeeCents === null) {
    // Tenant absorbs fee - calculate from order total (not PaymentIntent amount)
    // PaymentIntent amount might include fee if customer paid, so use order.totalCents
    try {
      stripeFeeCents = calculateStripeFee(order.totalCents);
      console.log(`[WEBHOOK] Tenant absorbs fee: calculated ${stripeFeeCents} cents from order total ${order.totalCents} cents`);
    } catch (error) {
      console.error('[WEBHOOK] Error calculating Stripe fee:', error);
      // Calculate estimated fee as fallback
      stripeFeeCents = calculateStripeFee(order.totalCents);
    }
  } else {
    // Customer already paid the fee - use the existing value
    console.log(`[WEBHOOK] Customer paid Stripe fee: ${stripeFeeCents} cents (already set)`);
  }

  const now = Math.floor(Date.now() / 1000);

  // Update order status, fee, and tax (if Stripe Tax was used)
  try {
    const updateData: any = {
      paymentStatus: 'succeeded',
      status: 'processing',
      stripeFeeCents, // Update fee (either keep existing or set calculated value)
      updatedAt: now,
    };
    
    // If Stripe Tax was used, update tax amount from Stripe's calculation
    if (taxCentsFromStripe !== null) {
      updateData.taxCents = taxCentsFromStripe;
      console.log(`[WEBHOOK] Updating order tax from Stripe Tax: ${taxCentsFromStripe} cents`);
    }
    
    await db
      .update(orders)
      .set(updateData)
      .where(eq(orders.id, orderId));

    // Note: Inventory is now deducted on order creation, not on payment success
    // This prevents double deduction. If you need to deduct on payment success instead,
    // remove the deduction from order creation and uncomment the line below:
    // await decreaseInventory(orderId, order.tenantId, order.siteId, db);

    console.log(`[WEBHOOK] Order ${orderId} payment succeeded and status updated`);
  } catch (error) {
    console.error(`[WEBHOOK] Error updating order ${orderId}:`, error);
    throw error;
  }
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
    console.error('[WEBHOOK] PaymentIntent missing orderId in metadata:', paymentIntent.id);
    throw new Error(`PaymentIntent ${paymentIntent.id} missing orderId in metadata`);
  }

  // Fetch order
  const orderRecords = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

  if (orderRecords.length === 0 || !orderRecords[0]) {
    console.error('[WEBHOOK] Order not found for payment intent:', paymentIntent.id);
    throw new Error(`Order ${orderId} not found for payment intent ${paymentIntent.id}`);
  }

  const order = orderRecords[0];

  // Verify payment intent ID matches
  if (order.stripePaymentIntentId !== paymentIntent.id) {
    console.error('[WEBHOOK] Payment intent ID mismatch for order:', orderId);
    throw new Error(`Payment intent ID mismatch for order ${orderId}`);
  }

  const now = Math.floor(Date.now() / 1000);

  // Update order payment status (keep order status as pending to allow retry)
  try {
    await db
      .update(orders)
      .set({
        paymentStatus: 'failed',
        updatedAt: now,
      })
      .where(eq(orders.id, orderId));

    console.log(`[WEBHOOK] Order ${orderId} payment failed and status updated`);
  } catch (error) {
    console.error(`[WEBHOOK] Error updating order ${orderId}:`, error);
    throw error;
  }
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
    console.error('[WEBHOOK] Charge missing payment_intent:', charge.id);
    throw new Error(`Charge ${charge.id} missing payment_intent`);
  }

  // Fetch order
  const orderRecords = await db
    .select()
    .from(orders)
    .where(eq(orders.stripePaymentIntentId, paymentIntentId))
    .limit(1);

  if (orderRecords.length === 0 || !orderRecords[0]) {
    console.error('[WEBHOOK] Order not found for charge:', charge.id);
    throw new Error(`Order not found for charge ${charge.id}`);
  }

  const order = orderRecords[0];
  const now = Math.floor(Date.now() / 1000);

  // Update order status
  try {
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

    console.log(`[WEBHOOK] Order ${order.id} refunded, inventory restored`);
  } catch (error) {
    console.error(`[WEBHOOK] Error processing refund for order ${order.id}:`, error);
    throw error;
  }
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
    console.error('[WEBHOOK] PaymentIntent missing orderId in metadata:', paymentIntent.id);
    throw new Error(`PaymentIntent ${paymentIntent.id} missing orderId in metadata`);
  }

  // Fetch order
  const orderRecords = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

  if (orderRecords.length === 0 || !orderRecords[0]) {
    console.error('[WEBHOOK] Order not found for payment intent:', paymentIntent.id);
    throw new Error(`Order ${orderId} not found for payment intent ${paymentIntent.id}`);
  }

  const order = orderRecords[0];

  // Verify payment intent ID matches
  if (order.stripePaymentIntentId !== paymentIntent.id) {
    console.error('[WEBHOOK] Payment intent ID mismatch for order:', orderId);
    throw new Error(`Payment intent ID mismatch for order ${orderId}`);
  }

  const now = Math.floor(Date.now() / 1000);

  // Update order payment status (keep order status as pending)
  try {
    await db
      .update(orders)
      .set({
        paymentStatus: 'failed',
        updatedAt: now,
      })
      .where(eq(orders.id, orderId));

    console.log(`[WEBHOOK] Order ${orderId} payment intent canceled and status updated`);
  } catch (error) {
    console.error(`[WEBHOOK] Error updating order ${orderId}:`, error);
    throw error;
  }
}

export { app as webhooks };

