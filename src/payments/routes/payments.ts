import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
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

    // Verify payment with Stripe (only if Stripe is configured)
    let paymentIntent: { status: string } | null = null;
    try {
      const stripeService = getStripeService(c.env);
      paymentIntent = await stripeService.getPaymentIntent(paymentIntentId);
    } catch (error) {
      // If Stripe is not configured, return error
      if (error instanceof Error && error.message.includes('STRIPE_SECRET_KEY')) {
        return c.json(
          {
            error: 'Stripe is not configured. Use /api/orders/{id}/payments/mock for testing.',
            code: 'STRIPE_NOT_CONFIGURED',
          },
          400
        );
      }
      throw error;
    }

    // Update order based on payment status
    const now = Math.floor(Date.now() / 1000);
    let paymentStatus: 'pending' | 'succeeded' | 'failed' | null = null;
    let orderStatus = order.status;

    if (!paymentIntent) {
      return c.json({ error: 'Payment intent not found' }, 400);
    }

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

// Route: POST /api/orders/{id}/payments/mock - Mock payment for testing
const mockPaymentRoute = createRoute({
  method: 'post',
  path: '/orders/{id}/payments/mock',
  tags: ['Payments'],
  summary: 'Mock payment (testing only)',
  description: 'Simulate a successful payment for testing. Only works when STRIPE_SECRET_KEY is not set or in development mode.',
  request: {
    params: GetOrderParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean().optional().default(true), // Simulate success or failure
          }),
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
      description: 'Payment mocked successfully',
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

app.openapi(mockPaymentRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { id: orderId } = c.req.valid('param');
    const { success } = c.req.valid('json');

    // Only allow mock payments in development or when Stripe is not configured
    const isDevelopment = c.env.ENVIRONMENT === 'development' || !c.env.STRIPE_SECRET_KEY;
    
    if (!isDevelopment && c.env.STRIPE_SECRET_KEY) {
      return c.json(
        {
          error: 'Mock payments are only available in development mode or when Stripe is not configured',
          code: 'MOCK_PAYMENT_DISABLED',
        },
        400
      );
    }

    // Fetch order
    const orderRecords = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);

    if (orderRecords.length === 0 || !orderRecords[0]) {
      return c.json({ error: 'Order not found' }, 404);
    }

    const order = orderRecords[0];

    // Check if order already has payment status
    if (order.paymentStatus === 'succeeded') {
      return c.json(
        {
          error: 'Order payment already succeeded',
          code: 'PAYMENT_ALREADY_SUCCEEDED',
        },
        400
      );
    }

    const now = Math.floor(Date.now() / 1000);
    let paymentStatus: 'succeeded' | 'failed' | 'unpaid' | 'pending' | null = null;
    let orderStatus = order.status;

    if (success) {
      paymentStatus = 'succeeded';
      orderStatus = 'processing';
    } else {
      paymentStatus = 'failed';
      // Keep order status as pending
    }

    // Update order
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
    console.error('Error mocking payment:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as payments };

