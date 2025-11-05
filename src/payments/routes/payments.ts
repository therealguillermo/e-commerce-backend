import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { createDb } from '../../lib/database/db';
import { orders } from '../../db/schema';
import { eq } from 'drizzle-orm';
import {
  ConfirmPaymentSchema,
  GetOrderParamsSchema,
  OrderResponseSchema,
  ErrorResponseSchema,
} from '../../lib/validation/schemas';
import { getStripeService } from '../services/stripe-service';

const app = new OpenAPIHono();

// Route: POST /api/orders/{id}/payments/confirm
const confirmPaymentRoute = createRoute({
  method: 'post',
  path: '/orders/{id}/payments/confirm',
  tags: ['Payments'],
  summary: 'Confirm payment',
  description: 'Confirm payment for an order. Called after frontend confirms payment with Stripe.js.',
  request: {
    params: GetOrderParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: ConfirmPaymentSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: OrderResponseSchema,
        },
      },
      description: 'Payment confirmed',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Bad request',
    },
    404: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Order not found',
    },
  },
});

app.openapi(confirmPaymentRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { id: orderId } = c.req.valid('param');
    const { paymentIntentId } = c.req.valid('json');

    // Fetch order
    const orderRecords = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (orderRecords.length === 0 || !orderRecords[0]) {
      return c.json({ error: 'Order not found' }, 404);
    }

    const order = orderRecords[0];

    // Verify payment intent ID matches
    if (order.stripePaymentIntentId !== paymentIntentId) {
      return c.json(
        {
          error: 'Payment intent ID does not match order',
          code: 'PAYMENT_INTENT_MISMATCH',
        },
        400
      );
    }

    // Verify payment with Stripe
    const stripeService = getStripeService(c.env);
    const paymentIntent = await stripeService.getPaymentIntent(paymentIntentId);

    // Update order based on payment status
    const now = Math.floor(Date.now() / 1000);
    let paymentStatus: 'pending' | 'succeeded' | 'failed' | null = null;
    let orderStatus = order.status;

    if (paymentIntent.status === 'succeeded') {
      paymentStatus = 'succeeded';
      orderStatus = 'processing';
    } else if (paymentIntent.status === 'requires_payment_method' || paymentIntent.status === 'canceled') {
      paymentStatus = 'failed';
      // Keep order status as pending
    } else {
      paymentStatus = 'pending';
    }

    await db
      .update(orders)
      .set({
        paymentStatus,
        status: orderStatus,
        updatedAt: now,
      })
      .where(eq(orders.id, orderId));

    // Fetch updated order
    const updatedOrderRecords = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (updatedOrderRecords.length === 0 || !updatedOrderRecords[0]) {
      return c.json({ error: 'Order not found after update' }, 404);
    }

    return c.json({
      order: updatedOrderRecords[0],
    });
  } catch (error) {
    console.error('Error confirming payment:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as payments };

