import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../../lib/database/db';
import { inventory, products } from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { 
  CreateInventorySchema, 
  UpdateInventorySchema,
  GetInventoriesQuerySchema,
  GetInventoryParamsSchema,
  InventoryResponseSchema,
  InventoriesResponseSchema,
  ErrorResponseSchema 
} from '../../lib/validation/schemas';
import { requireAuth } from '../../auth/helpers/auth-helper';

const app = new OpenAPIHono();

// Route: GET /api/inventory - List inventory records
const getInventoriesRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['Inventory'],
  summary: 'List inventory records',
  description: 'Get all inventory records for the authenticated tenant',
  request: {
    query: GetInventoriesQuerySchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: InventoriesResponseSchema,
        },
      },
      description: 'List of inventory records',
    },
    401: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Unauthorized',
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

// Route: GET /api/inventory/{productId} - Get inventory for a product
const getInventoryRoute = createRoute({
  method: 'get',
  path: '/{productId}',
  tags: ['Inventory'],
  summary: 'Get inventory for a product',
  description: 'Get inventory record for a specific product',
  request: {
    params: GetInventoryParamsSchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: InventoryResponseSchema,
        },
      },
      description: 'Inventory record',
    },
    404: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Inventory record not found',
    },
    401: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Unauthorized',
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

// Route: POST /api/inventory - Create inventory record
const createInventoryRoute = createRoute({
  method: 'post',
  path: '/',
  tags: ['Inventory'],
  summary: 'Create inventory record',
  description: 'Create a new inventory record for a product',
  request: {
    body: {
      content: {
        'application/json': {
          schema: CreateInventorySchema.extend({
            siteId: z.string().uuid('Invalid site ID format'),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: InventoryResponseSchema,
        },
      },
      description: 'Inventory record created successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Bad request',
    },
    401: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Unauthorized',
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

// Route: PUT /api/inventory/{productId} - Update inventory record
const updateInventoryRoute = createRoute({
  method: 'put',
  path: '/{productId}',
  tags: ['Inventory'],
  summary: 'Update inventory record',
  description: 'Update an existing inventory record for a product',
  request: {
    params: GetInventoryParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: UpdateInventorySchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: InventoryResponseSchema,
        },
      },
      description: 'Inventory record updated successfully',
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
      description: 'Inventory record not found',
    },
    401: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Unauthorized',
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

// Handler: GET /api/inventory
app.openapi(getInventoriesRoute, async (c) => {
  try {
    const user = await requireAuth(c);
    const db = createDb(c.env);
    const query = c.req.valid('query');

    // Build where conditions
    const conditions = [eq(inventory.tenantId, user.tenantId)];

    if (query.siteId) {
      conditions.push(eq(inventory.siteId, query.siteId));
    }

    if (query.productId) {
      conditions.push(eq(inventory.productId, query.productId));
    }

    // Get total count
    const totalRecords = await db
      .select()
      .from(inventory)
      .where(and(...conditions));

    const total = totalRecords.length;

    // Get paginated results
    let queryBuilder = db
      .select()
      .from(inventory)
      .where(and(...conditions))
      .orderBy(desc(inventory.id));

    if (query.limit) {
      queryBuilder = queryBuilder.limit(query.limit);
    }
    if (query.offset) {
      queryBuilder = queryBuilder.offset(query.offset);
    }

    const inventories = await queryBuilder;

    return c.json({
      inventories,
      total,
    });
  } catch (error) {
    console.error('Error fetching inventories:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Handler: GET /api/inventory/{productId}
app.openapi(getInventoryRoute, async (c) => {
  try {
    const user = await requireAuth(c);
    const db = createDb(c.env);
    const { productId } = c.req.valid('param');

    // Verify product belongs to user's tenant
    const productRecords = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.tenantId, user.tenantId)))
      .limit(1);

    if (productRecords.length === 0 || !productRecords[0]) {
      return c.json({ error: 'Product not found or access denied' }, 404);
    }

    // Get inventory record
    const inventoryRecords = await db
      .select()
      .from(inventory)
      .where(
        and(
          eq(inventory.productId, productId),
          eq(inventory.tenantId, user.tenantId)
        )
      )
      .limit(1);

    if (inventoryRecords.length === 0 || !inventoryRecords[0]) {
      return c.json({ error: 'Inventory record not found' }, 404);
    }

    return c.json({ inventory: inventoryRecords[0] });
  } catch (error) {
    console.error('Error fetching inventory:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Handler: POST /api/inventory
app.openapi(createInventoryRoute, async (c) => {
  try {
    const user = await requireAuth(c);
    const db = createDb(c.env);
    const body = c.req.valid('json');

    // Verify product belongs to user's tenant
    const productRecords = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.id, body.productId),
          eq(products.tenantId, user.tenantId),
          eq(products.siteId, body.siteId)
        )
      )
      .limit(1);

    if (productRecords.length === 0 || !productRecords[0]) {
      return c.json({ error: 'Product not found or does not belong to this tenant/site' }, 400);
    }

    // Check if inventory record already exists
    const existingInventory = await db
      .select()
      .from(inventory)
      .where(
        and(
          eq(inventory.productId, body.productId),
          eq(inventory.tenantId, user.tenantId),
          eq(inventory.siteId, body.siteId)
        )
      )
      .limit(1);

    if (existingInventory.length > 0) {
      return c.json({ error: 'Inventory record already exists for this product. Use PUT to update.' }, 400);
    }

    // Create inventory record
    const inventoryId = crypto.randomUUID();
    const now = Math.floor(Date.now() / 1000);

    const newInventory = {
      id: inventoryId,
      tenantId: user.tenantId,
      siteId: body.siteId,
      productId: body.productId,
      quantity: body.quantity,
      safetyStock: body.safetyStock ?? 0,
    };

    await db.insert(inventory).values(newInventory);

    return c.json({ inventory: newInventory }, 201);
  } catch (error) {
    console.error('Error creating inventory:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Handler: PUT /api/inventory/{productId}
app.openapi(updateInventoryRoute, async (c) => {
  try {
    const user = await requireAuth(c);
    const db = createDb(c.env);
    const { productId } = c.req.valid('param');
    const body = c.req.valid('json');

    // Verify product belongs to user's tenant
    const productRecords = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.tenantId, user.tenantId)))
      .limit(1);

    if (productRecords.length === 0 || !productRecords[0]) {
      return c.json({ error: 'Product not found or access denied' }, 404);
    }

    // Get existing inventory record
    const inventoryRecords = await db
      .select()
      .from(inventory)
      .where(
        and(
          eq(inventory.productId, productId),
          eq(inventory.tenantId, user.tenantId)
        )
      )
      .limit(1);

    if (inventoryRecords.length === 0 || !inventoryRecords[0]) {
      return c.json({ error: 'Inventory record not found' }, 404);
    }

    const existingInventory = inventoryRecords[0];

    // Update inventory
    const updateData: Partial<typeof existingInventory> = {};
    if (body.quantity !== undefined) {
      updateData.quantity = body.quantity;
    }
    if (body.safetyStock !== undefined) {
      updateData.safetyStock = body.safetyStock;
    }

    await db
      .update(inventory)
      .set(updateData)
      .where(eq(inventory.id, existingInventory.id));

    // Fetch updated inventory
    const updatedInventoryRecords = await db
      .select()
      .from(inventory)
      .where(eq(inventory.id, existingInventory.id))
      .limit(1);

    if (updatedInventoryRecords.length === 0 || !updatedInventoryRecords[0]) {
      return c.json({ error: 'Inventory record not found after update' }, 404);
    }

    return c.json({ inventory: updatedInventoryRecords[0] });
  } catch (error) {
    console.error('Error updating inventory:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization')) {
        return c.json({ error: error.message }, 401);
      }
      // Return more specific error messages for debugging
      if (error.message.includes('CHECK constraint') || error.message.includes('constraint')) {
        return c.json({ 
          error: 'Database constraint violation',
          details: error.message 
        }, 400);
      }
    }
    return c.json({ 
      error: 'Internal server error',
      details: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

export { app as inventory };

