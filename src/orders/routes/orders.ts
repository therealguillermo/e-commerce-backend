import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../../lib/database/db';
import { orders, orderItems } from '../../db/schema';
import { eq, and, sql, desc } from 'drizzle-orm';
import {
  CreateOrderSchema,
  UpdateOrderStatusSchema,
  CancelOrderSchema,
  GetOrdersQuerySchema,
  GetOrderParamsSchema,
  OrderResponseSchema,
  OrderWithItemsResponseSchema,
  OrdersResponseSchema,
  OrderWithPaymentResponseSchema,
  ErrorResponseSchema,
} from '../../lib/validation/schemas';
import { requireAuth } from '../../auth/helpers/auth-helper';
import {
  generateOrderNumber,
  validateOrderItems,
  checkInventory,
  calculateOrderTotals,
  getTenantIdFromSite,
} from '../helpers/order-helpers';
import { getStripeService } from '../../payments/services/stripe-service';
import { restoreInventory, deductInventoryOnOrder } from '../helpers/inventory-helpers';
import { calculateSalesTax } from '../helpers/tax-helpers';

const app = new OpenAPIHono();

// Route: POST /api/orders - Create Order
const createOrderRoute = createRoute({
  method: 'post',
  path: '/',
  tags: ['Orders'],
  summary: 'Create order',
  description: 'Create a new order from cart items. All prices are calculated server-side from database values.',
  request: {
    body: {
      content: {
        'application/json': {
          schema: CreateOrderSchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: OrderWithPaymentResponseSchema,
        },
      },
      description: 'Order created successfully',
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
      description: 'Site or product not found',
    },
    500: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Internal server error',
    },
  },
});

app.openapi(createOrderRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const body = c.req.valid('json');

    // Get tenantId from siteId
    const tenantId = await getTenantIdFromSite(body.siteId, db);
    if (!tenantId) {
      return c.json({ error: 'Site not found' }, 404);
    }

    // Get user if authenticated (optional)
    let userId: string | null = null;
    try {
      const user = await requireAuth(c);
      userId = user.userId;
      // Verify user belongs to the same tenant
      if (user.tenantId !== tenantId) {
        return c.json({ error: 'Site does not belong to your tenant' }, 403);
      }
    } catch {
      // Guest checkout - userId remains null
    }

    // Validate and fetch product data with prices
    const validationResult = await validateOrderItems(
      body.items,
      tenantId,
      body.siteId,
      db
    );

    if (!validationResult.valid || !validationResult.fetchedPrices || !validationResult.productData) {
      return c.json(
        {
          error: 'Validation failed',
          code: 'VALIDATION_ERROR',
          details: validationResult.errors,
        },
        400
      );
    }

    // Check inventory
    const inventoryCheck = await checkInventory(body.items, tenantId, body.siteId, db);
    if (!inventoryCheck.valid) {
      return c.json(
        {
          error: 'Insufficient inventory',
          code: 'INSUFFICIENT_INVENTORY',
          details: inventoryCheck.errors,
        },
        400
      );
    }

    // Calculate totals
    const itemsWithPrices = body.items.map((item) => {
      const priceCents = validationResult.fetchedPrices!.get(item.productId)!;
      return {
        quantity: item.quantity,
        unitPriceCents: priceCents,
      };
    });

    const shippingCents = body.shippingCents ?? 0;
    const discountCents = body.discountCents ?? 0;
    const currencyCode = body.currencyCode ?? 'USD';

    // Calculate subtotal first
    const subtotalCents = itemsWithPrices.reduce(
      (sum, item) => sum + item.quantity * item.unitPriceCents,
      0
    );

    // Calculate tax server-side (ignore client-provided tax for security)
    // If client provides taxCents, we'll still recalculate to ensure accuracy
    let taxCents: number;
    try {
      taxCents = await calculateSalesTax(
        subtotalCents,
        body.shippingAddress,
        currencyCode,
        c.env
      );
      console.log(`[TAX] Calculated tax: ${taxCents} cents for address in ${body.shippingAddress.state}, ${body.shippingAddress.country}`);
    } catch (error) {
      console.error('[TAX] Error calculating tax, defaulting to 0:', error);
      taxCents = 0;
    }

    const totals = calculateOrderTotals(itemsWithPrices, taxCents, shippingCents, discountCents);

    // Generate order number
    const orderNumber = await generateOrderNumber(tenantId, db);

    // Create order
    const now = Math.floor(Date.now() / 1000);
    const orderId = crypto.randomUUID();

    const newOrder = {
      id: orderId,
      tenantId,
      siteId: body.siteId,
      userId,
      orderNumber,
      status: 'pending' as const,
      currencyCode,
      subtotalCents: totals.subtotalCents,
      taxCents: totals.taxCents,
      shippingCents: totals.shippingCents,
      discountCents: totals.discountCents,
      totalCents: totals.totalCents,
      customerEmail: body.customerEmail,
      customerName: body.customerName,
      shippingAddress: body.shippingAddress,
      billingAddress: body.billingAddress,
      notes: body.notes ?? null,
      stripePaymentIntentId: null,
      paymentStatus: null,
      stripeFeeCents: null, // Will be populated when payment succeeds
      createdAt: now,
      updatedAt: now,
      cancelledAt: null,
    };

    // Insert order
    await db.insert(orders).values(newOrder);

    // Create order items
    const orderItemsToInsert = body.items.map((item) => {
      const productData = validationResult.productData!.get(item.productId)!;
      return {
        id: crypto.randomUUID(),
        orderId,
        productId: item.productId,
        quantity: item.quantity,
        unitPriceCents: productData.priceCents,
        totalPriceCents: item.quantity * productData.priceCents,
        productTitle: productData.productTitle,
        createdAt: now,
      };
    });

    await db.insert(orderItems).values(orderItemsToInsert);

    // Deduct inventory immediately on order creation
    const inventoryDeduction = await deductInventoryOnOrder(
      body.items,
      tenantId,
      body.siteId,
      db
    );
    if (!inventoryDeduction.success) {
      // Log errors but don't fail the order - inventory was already checked
      console.error('Inventory deduction errors:', inventoryDeduction.errors);
    }

    // Set payment status to 'unpaid' initially
    await db
      .update(orders)
      .set({ paymentStatus: 'unpaid' })
      .where(eq(orders.id, orderId));

    const orderWithPaymentStatus = {
      ...newOrder,
      paymentStatus: 'unpaid' as const,
    };

    // Try to create Stripe PaymentIntent if Stripe is configured (optional)
    let paymentIntent = null;
    try {
      console.log('[STRIPE] Checking for STRIPE_SECRET_KEY...');
      console.log('[STRIPE] Has STRIPE_SECRET_KEY:', !!c.env.STRIPE_SECRET_KEY);
      console.log('[STRIPE] Key prefix:', c.env.STRIPE_SECRET_KEY?.substring(0, 15) || 'N/A');
      
      if (c.env.STRIPE_SECRET_KEY) {
        console.log('[STRIPE] Initializing Stripe service...');
        // For Cloudflare Workers, createFetchHttpClient() will use global fetch automatically
        // No need to pass fetch explicitly
        const stripeService = getStripeService(c.env);
        console.log('[STRIPE] Stripe service initialized successfully');
        
        console.log('[STRIPE] Creating PaymentIntent with params:', {
          amount: totals.totalCents,
          currency: currencyCode,
          metadata: { orderId, orderNumber, tenantId, siteId: body.siteId }
        });
        
        // Create PaymentIntent with shipping address for Stripe Tax (if enabled)
        // Note: We calculate tax ourselves, but Stripe Tax can be enabled for automatic tax collection/reporting
        paymentIntent = await stripeService.createPaymentIntent({
          amount: totals.totalCents,
          currency: currencyCode,
          metadata: {
            orderId,
            orderNumber,
            tenantId,
            siteId: body.siteId,
          },
          // Enable automatic tax if you have Stripe Tax configured
          // This is optional - you can enable it in your Stripe dashboard
          automaticTax: {
            enabled: false, // Set to true if you have Stripe Tax enabled
          },
          // Include shipping address (required if automatic_tax is enabled)
          // Stripe requires shipping[name] when shipping address is provided
          shipping: {
            name: body.customerName, // Required by Stripe when shipping address is provided
            address: {
              line1: body.shippingAddress.street,
              ...(body.shippingAddress.street2 ? { line2: body.shippingAddress.street2 } : {}),
              city: body.shippingAddress.city,
              state: body.shippingAddress.state,
              postal_code: body.shippingAddress.zip,
              country: body.shippingAddress.country,
            },
          },
        });

        console.log('[STRIPE] PaymentIntent created successfully:', {
          id: paymentIntent.id,
          hasClientSecret: !!paymentIntent.clientSecret
        });

        // Update order with payment intent ID
        console.log('[STRIPE] Updating order with PaymentIntent ID...');
        await db
          .update(orders)
          .set({ 
            stripePaymentIntentId: paymentIntent.id,
            paymentStatus: 'pending' // Change to pending when payment intent is created
          })
          .where(eq(orders.id, orderId));

        orderWithPaymentStatus.stripePaymentIntentId = paymentIntent.id;
        orderWithPaymentStatus.paymentStatus = 'pending' as const;
        console.log('[STRIPE] Order updated successfully with PaymentIntent');
      } else {
        console.log('[STRIPE] STRIPE_SECRET_KEY not found, skipping PaymentIntent creation');
      }
    } catch (error) {
      console.error('[STRIPE] Error creating Stripe PaymentIntent (non-fatal):', error);
      if (error instanceof Error) {
        console.error('[STRIPE] Error details:', {
          message: error.message,
          name: error.name,
          stack: error.stack,
          hasStripeKey: !!c.env.STRIPE_SECRET_KEY,
          stripeKeyPrefix: c.env.STRIPE_SECRET_KEY?.substring(0, 15) || 'N/A'
        });
      }
      // Continue without Stripe - order is still created successfully
      // Payment can be set up later via separate payment endpoint
    }

    // Return order (with or without payment intent)
    const response: any = {
      order: orderWithPaymentStatus,
    };

    if (paymentIntent) {
      response.paymentIntent = paymentIntent;
    }

    return c.json(response, 201);
  } catch (error) {
    console.error('Error creating order:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization') || error.message.includes('Invalid')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Route: GET /api/orders/{id} - Get Order
const getOrderRoute = createRoute({
  method: 'get',
  path: '/{id}',
  tags: ['Orders'],
  summary: 'Get order',
  description: 'Get a single order by ID. Users can only view their own orders, admins can view all tenant orders.',
  request: {
    params: GetOrderParamsSchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: OrderWithItemsResponseSchema,
        },
      },
      description: 'Order details',
    },
    404: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Order not found',
    },
    403: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Access denied',
    },
  },
});

app.openapi(getOrderRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { id } = c.req.valid('param');

    // Try to get user if authenticated
    let user: { userId: string; tenantId: string; role: string } | null = null;
    try {
      user = await requireAuth(c);
    } catch {
      // Guest access - check if order exists and allow access by order number + email
      // For now, we'll require authentication for security
      return c.json({ error: 'Authentication required to view orders' }, 401);
    }

    // Fetch order
    const orderRecords = await db.select().from(orders).where(eq(orders.id, id)).limit(1);

    if (orderRecords.length === 0 || !orderRecords[0]) {
      return c.json({ error: 'Order not found' }, 404);
    }

    const order = orderRecords[0];

    // Check authorization
    if (order.tenantId !== user.tenantId) {
      return c.json({ error: 'Access denied to this order' }, 403);
    }

    // Regular users can only view their own orders
    if (user.role !== 'owner' && user.role !== 'admin') {
      if (order.userId !== user.userId) {
        return c.json({ error: 'Access denied to this order' }, 403);
      }
    }

    // Fetch order items
    const items = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, id));

    return c.json({
      order,
      items,
    });
  } catch (error) {
    console.error('Error fetching order:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Route: GET /api/orders - List Orders
const listOrdersRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['Orders'],
  summary: 'List orders',
  description: 'List orders for the authenticated user. Regular users see only their orders, admins see all tenant orders.',
  request: {
    query: GetOrdersQuerySchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: OrdersResponseSchema,
        },
      },
      description: 'List of orders',
    },
    401: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Authentication required',
    },
  },
});

app.openapi(listOrdersRoute, async (c) => {
  try {
    const user = await requireAuth(c);
    const db = createDb(c.env);
    const { siteId, status, limit = 50, offset = 0 } = c.req.valid('query');

    // Build query conditions
    const conditions = [eq(orders.tenantId, user.tenantId)];

    // Regular users can only see their own orders
    if (user.role !== 'owner' && user.role !== 'admin') {
      conditions.push(eq(orders.userId, user.userId));
    }

    // Add filters
    if (siteId) {
      conditions.push(eq(orders.siteId, siteId));
    }

    if (status) {
      conditions.push(eq(orders.status, status));
    }

    // Fetch orders
    const ordersList = await db
      .select()
      .from(orders)
      .where(and(...conditions))
      .limit(Math.min(limit, 100))
      .offset(offset)
      .orderBy(desc(orders.createdAt));

    // Get total count
    const totalResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(orders)
      .where(and(...conditions));

    const total = totalResult[0]?.count ?? 0;

    return c.json({
      orders: ordersList,
      total,
      limit,
      offset,
    });
  } catch (error) {
    console.error('Error listing orders:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Route: PUT /api/orders/{id}/status - Update Order Status
const updateOrderStatusRoute = createRoute({
  method: 'put',
  path: '/{id}/status',
  tags: ['Orders'],
  summary: 'Update order status',
  description: 'Update order status (Admin/Owner only)',
  request: {
    params: GetOrderParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: UpdateOrderStatusSchema,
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
      description: 'Order status updated',
    },
    403: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Access denied',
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

app.openapi(updateOrderStatusRoute, async (c) => {
  try {
    const user = await requireAuth(c);
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');

    // Check authorization (Admin/Owner only)
    if (user.role !== 'owner' && user.role !== 'admin') {
      return c.json({ error: 'Insufficient permissions' }, 403);
    }

    // Fetch order
    const orderRecords = await db.select().from(orders).where(eq(orders.id, id)).limit(1);

    if (orderRecords.length === 0 || !orderRecords[0]) {
      return c.json({ error: 'Order not found' }, 404);
    }

    const order = orderRecords[0];

    // Check tenant ownership
    if (order.tenantId !== user.tenantId) {
      return c.json({ error: 'Access denied to this order' }, 403);
    }

    // Update order status
    const now = Math.floor(Date.now() / 1000);
    await db
      .update(orders)
      .set({
        status: body.status,
        updatedAt: now,
        // Optionally update notes if provided
        ...(body.notes && { notes: body.notes }),
      })
      .where(eq(orders.id, id));

    // Fetch updated order
    const updatedOrderRecords = await db.select().from(orders).where(eq(orders.id, id)).limit(1);

    if (updatedOrderRecords.length === 0 || !updatedOrderRecords[0]) {
      return c.json({ error: 'Order not found after update' }, 404);
    }

    return c.json({
      order: updatedOrderRecords[0],
    });
  } catch (error) {
    console.error('Error updating order status:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Route: POST /api/orders/{id}/cancel - Cancel Order
const cancelOrderRoute = createRoute({
  method: 'post',
  path: '/{id}/cancel',
  tags: ['Orders'],
  summary: 'Cancel order',
  description: 'Cancel an order. Only pending or processing orders can be cancelled.',
  request: {
    params: GetOrderParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: CancelOrderSchema,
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
      description: 'Order cancelled',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Order cannot be cancelled',
    },
    403: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Access denied',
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

app.openapi(cancelOrderRoute, async (c) => {
  try {
    const user = await requireAuth(c);
    const db = createDb(c.env);
    const { id } = c.req.valid('param');

    // Fetch order
    const orderRecords = await db.select().from(orders).where(eq(orders.id, id)).limit(1);

    if (orderRecords.length === 0 || !orderRecords[0]) {
      return c.json({ error: 'Order not found' }, 404);
    }

    const order = orderRecords[0];

    // Check authorization
    if (order.tenantId !== user.tenantId) {
      return c.json({ error: 'Access denied to this order' }, 403);
    }

    // Regular users can only cancel their own orders
    if (user.role !== 'owner' && user.role !== 'admin') {
      if (order.userId !== user.userId) {
        return c.json({ error: 'Access denied to this order' }, 403);
      }
    }

    // Check if order can be cancelled
    if (order.status !== 'pending' && order.status !== 'processing') {
      return c.json(
        {
          error: 'Order cannot be cancelled',
          code: 'INVALID_STATUS',
          details: {
            currentStatus: order.status,
            message: 'Only pending or processing orders can be cancelled',
          },
        },
        400
      );
    }

    // If payment succeeded, initiate refund via Stripe
    if (order.paymentStatus === 'succeeded' && order.stripePaymentIntentId) {
      try {
        const stripeService = getStripeService(c.env);
        // Get the payment intent to find the charge
        const paymentIntent = await stripeService.getPaymentIntent(order.stripePaymentIntentId);
        
        // If payment intent has a charge, refund it
        if (paymentIntent.latest_charge && typeof paymentIntent.latest_charge === 'string') {
          await stripeService.refundPayment(paymentIntent.latest_charge);
        }
      } catch (error) {
        console.error('Error refunding payment:', error);
        // Continue with cancellation even if refund fails
      }
    }

    // Restore inventory if payment was successful
    if (order.paymentStatus === 'succeeded') {
      await restoreInventory(order.id, order.tenantId, order.siteId, db);
    }

    // Update order status
    const now = Math.floor(Date.now() / 1000);
    await db
      .update(orders)
      .set({
        status: 'cancelled',
        updatedAt: now,
        cancelledAt: now,
      })
      .where(eq(orders.id, id));

    // Fetch updated order
    const updatedOrderRecords = await db.select().from(orders).where(eq(orders.id, id)).limit(1);

    if (updatedOrderRecords.length === 0 || !updatedOrderRecords[0]) {
      return c.json({ error: 'Order not found after cancellation' }, 404);
    }

    return c.json({
      order: updatedOrderRecords[0],
    });
  } catch (error) {
    console.error('Error cancelling order:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as orders };

