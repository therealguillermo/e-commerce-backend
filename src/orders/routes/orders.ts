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
import { calculateSalesTax, calculateStripeFee, calculateStripeFeeWithCustomerPays, getTenantPaymentSettings, getTenantTaxSettings } from '../helpers/tax-helpers';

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

    // Get tenant tax and payment settings
    // getTenantTaxSettings will prefer Stripe Tax if Stripe is configured
    const taxSettings = await getTenantTaxSettings(db, tenantId, c.env);
    const paymentSettings = await getTenantPaymentSettings(db, tenantId);
    
    // Determine if using Stripe Tax API
    // Stripe Tax is preferred because it keeps fees off tax (correct behavior)
    const useStripeTax = taxSettings.taxCalculationMethod === 'stripe_tax' && c.env?.STRIPE_SECRET_KEY;
    
    if (!useStripeTax && c.env?.STRIPE_SECRET_KEY) {
      console.warn(`[TAX] Stripe Tax not enabled for tenant ${tenantId}. Consider enabling Stripe Tax to avoid fees on tax.`);
    }
    
    let taxCents: number;
    let stripeFeeCents: number | null = null;
    let paymentTotalCents: number;
    
    if (useStripeTax) {
      // Using Stripe Tax: Tax is calculated by Stripe, fee is only on product cost
      // Don't calculate tax here - Stripe will do it
      taxCents = 0; // Will be updated from Stripe response
      
      // Calculate Stripe fee ONLY on subtotal + shipping - discount (NOT including tax)
      const baseAmountCents = subtotalCents + shippingCents - discountCents;
      
      if (paymentSettings.stripeFeeHandling === 'customer_pays') {
        // Fee calculated on base amount only (no tax)
        const { feeCents, paymentAmountCents } = calculateStripeFeeWithCustomerPays(baseAmountCents);
        stripeFeeCents = feeCents;
        // PaymentIntent amount = base amount + fee (Stripe will add tax automatically)
        paymentTotalCents = paymentAmountCents;
        console.log(`[STRIPE_TAX] Customer pays fee on base amount: ${baseAmountCents} cents, fee: ${feeCents} cents, payment base: ${paymentAmountCents} cents (tax will be added by Stripe)`);
      } else {
        // Tenant absorbs fee
        stripeFeeCents = null;
        // PaymentIntent amount = base amount (Stripe will add tax automatically)
        paymentTotalCents = baseAmountCents;
        console.log(`[STRIPE_TAX] Tenant absorbs fee, payment base: ${baseAmountCents} cents (tax will be added by Stripe)`);
      }
    } else {
      // Manual tax calculation (DEPRECATED - Use Stripe Tax instead)
      // Manual tax has limitations:
      // - Uses simplified state-level rates only
      // - Requires careful fee calculation to avoid fees on tax
      // - No automatic tax reporting
      // Stripe Tax is preferred and should be used when available
      console.warn(`[TAX] Using manual tax calculation for tenant ${tenantId}. Consider enabling Stripe Tax for better accuracy and fee handling.`);
      try {
        taxCents = await calculateSalesTax(
          subtotalCents,
          body.shippingAddress,
          tenantId,
          db,
          currencyCode,
          c.env
        );
        console.log(`[TAX] Calculated tax: ${taxCents} cents for address in ${body.shippingAddress.state}, ${body.shippingAddress.country}`);
      } catch (error) {
        console.error('[TAX] Error calculating tax, defaulting to 0:', error);
        taxCents = 0;
      }

      const totals = calculateOrderTotals(itemsWithPrices, taxCents, shippingCents, discountCents);
      
      // Calculate Stripe fee if customer pays
      if (paymentSettings.stripeFeeHandling === 'customer_pays') {
        // Calculate fee on subtotal only (not including tax) to keep costs lower
        const baseAmountCents = subtotalCents + shippingCents - discountCents;
        const { feeCents, paymentAmountCents } = calculateStripeFeeWithCustomerPays(baseAmountCents);
        stripeFeeCents = feeCents;
        // Payment total = base + fee + tax
        paymentTotalCents = paymentAmountCents + taxCents;
        console.log(`[PAYMENT] Customer pays Stripe fee on base: ${baseAmountCents} cents, fee: ${feeCents} cents, tax: ${taxCents} cents, total: ${paymentTotalCents} cents`);
      } else {
        // Tenant absorbs - fee calculated later in webhook
        stripeFeeCents = null;
        paymentTotalCents = totals.totalCents;
        console.log(`[PAYMENT] Tenant absorbs Stripe fee`);
      }
    }
    
    // Calculate totals for order record (use calculated tax or 0 if Stripe Tax)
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
      stripeFeeCents: stripeFeeCents, // Set if customer pays, otherwise null (will be populated in webhook if tenant absorbs)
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
          amount: paymentTotalCents,
          currency: currencyCode,
          metadata: { orderId, orderNumber, tenantId, siteId: body.siteId },
          stripeFeeHandling: paymentSettings.stripeFeeHandling,
          stripeFeeCents: stripeFeeCents
        });
        
        // Create PaymentIntent
        // If using Stripe Tax: amount is base (subtotal + shipping - discount + fee if customer pays)
        // Stripe will automatically add tax to the final charge
        // If using manual tax: amount includes everything (subtotal + tax + shipping - discount + fee if customer pays)
        try {
          paymentIntent = await stripeService.createPaymentIntent({
            amount: paymentTotalCents,
            currency: currencyCode,
            metadata: {
              orderId,
              orderNumber,
              tenantId,
              siteId: body.siteId,
            },
            // Enable Stripe Tax if tenant has it configured
            automaticTax: {
              enabled: useStripeTax,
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
          
          // If using Stripe Tax, update tax amount from PaymentIntent response
          // Note: We'll need to retrieve the PaymentIntent to get the tax amount
          // For now, we'll update it in the webhook when payment succeeds
          if (useStripeTax) {
            console.log(`[STRIPE_TAX] PaymentIntent created with automatic tax, tax will be calculated by Stripe`);
          }
        } catch (stripeError: any) {
          // Check if error is due to Stripe Tax not being enabled
          const errorMessage = stripeError?.message || '';
          const isStripeTaxError = errorMessage.includes('automatic_tax') || 
                                   errorMessage.includes('parameter_unknown');
          
          if (useStripeTax && isStripeTaxError) {
            // Stripe Tax was requested but isn't enabled in Stripe account
            // Fall back to manual tax calculation
            console.error(`[STRIPE_TAX] Stripe Tax not enabled in Stripe account. Falling back to manual tax calculation.`);
            console.error(`[STRIPE_TAX] To enable Stripe Tax: Go to Stripe Dashboard → Settings → Tax and enable Stripe Tax`);
            
            // Recalculate with manual tax
            try {
              const manualTaxCents = await calculateSalesTax(
                subtotalCents,
                body.shippingAddress,
                tenantId,
                db,
                currencyCode,
                c.env
              );
              
              const manualTotals = calculateOrderTotals(itemsWithPrices, manualTaxCents, shippingCents, discountCents);
              
              // Recalculate payment total with manual tax
              let manualPaymentTotalCents: number;
              if (paymentSettings.stripeFeeHandling === 'customer_pays') {
                const baseAmountCents = subtotalCents + shippingCents - discountCents;
                const { feeCents, paymentAmountCents } = calculateStripeFeeWithCustomerPays(baseAmountCents);
                manualPaymentTotalCents = paymentAmountCents + manualTaxCents;
                stripeFeeCents = feeCents;
              } else {
                manualPaymentTotalCents = manualTotals.totalCents;
              }
              
              // Update order with manual tax
              await db
                .update(orders)
                .set({
                  taxCents: manualTaxCents,
                  totalCents: manualTotals.totalCents,
                  stripeFeeCents: stripeFeeCents,
                })
                .where(eq(orders.id, orderId));
              
              // Update local order object
              orderWithPaymentStatus.taxCents = manualTaxCents;
              orderWithPaymentStatus.totalCents = manualTotals.totalCents;
              orderWithPaymentStatus.stripeFeeCents = stripeFeeCents;
              paymentTotalCents = manualPaymentTotalCents;
              
              // Try creating PaymentIntent again without Stripe Tax
              paymentIntent = await stripeService.createPaymentIntent({
                amount: manualPaymentTotalCents,
                currency: currencyCode,
                metadata: {
                  orderId,
                  orderNumber,
                  tenantId,
                  siteId: body.siteId,
                },
                automaticTax: {
                  enabled: false, // Disable Stripe Tax
                },
                shipping: {
                  name: body.customerName,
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
              
              console.log(`[TAX] Falled back to manual tax: ${manualTaxCents} cents`);
            } catch (fallbackError) {
              console.error('[TAX] Error in fallback to manual tax:', fallbackError);
              // Continue without PaymentIntent - order is still created
              throw stripeError; // Re-throw original error
            }
          } else {
            // Some other Stripe error - re-throw it
            throw stripeError;
          }
        }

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
    // Include paymentTotalCents so frontend knows the actual amount to charge
    const response: any = {
      order: orderWithPaymentStatus,
      paymentTotalCents: paymentTotalCents, // Final amount including Stripe fee if customer pays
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

