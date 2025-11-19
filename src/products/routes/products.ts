import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../../lib/database/db';
import { products, categories, images, productImages, inventory } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { cleanupImageIfUnused } from '../../lib/images/image-cleanup';
import { 
  CreateProductSchema, 
  UpdateProductSchema, 
  GetProductsQuerySchema,
  ProductResponseSchema,
  ProductsResponseSchema,
  ErrorResponseSchema 
} from '../../lib/validation/schemas';
import { authMiddleware, enforceTenantIsolation } from '../../auth/middleware/auth';
import { requireAuth, requireTenantAccess } from '../../auth/helpers/auth-helper';

const app = new OpenAPIHono();

// Note: Authentication middleware is applied per route
// GET routes are public, write operations require authentication

// Helper function to get or create the "Main" category for a site
async function getOrCreateMainCategory(db: ReturnType<typeof createDb>, tenantId: string, siteId: string) {
  // Try to find existing Main category
  const existingMain = await db.select()
    .from(categories)
    .where(and(
      eq(categories.tenantId, tenantId),
      eq(categories.siteId, siteId),
      eq(categories.slug, 'main')
    ))
    .limit(1);
  
  if (existingMain.length > 0) {
    return existingMain[0];
  }
  
  // Create Main category if it doesn't exist
  const mainCategory = {
    id: crypto.randomUUID(),
    tenantId,
    siteId,
    slug: 'main',
    name: 'Main',
    parentId: null,
  };
  
  await db.insert(categories).values(mainCategory);
  return mainCategory;
}

// Route definitions
const getProductsRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['Products'],
  summary: 'Get all products',
  description: 'Retrieve products for a tenant. Optionally filter by site and/or category.',
  request: {
    query: GetProductsQuerySchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: ProductsResponseSchema,
        },
      },
      description: 'List of products',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Bad request',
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

const getProductRoute = createRoute({
  method: 'get',
  path: '/{id}',
  tags: ['Products'],
  summary: 'Get single product',
  description: 'Retrieve a single product by ID',
  request: {
    params: z.object({
      id: z.string().uuid('Invalid product ID format'),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: ProductResponseSchema,
        },
      },
      description: 'Product details',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Invalid product ID format',
    },
    404: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Product not found',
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

const createProductRoute = createRoute({
  method: 'post',
  path: '/',
  tags: ['Products'],
  summary: 'Create product',
  description: 'Create a new product',
  request: {
    body: {
      content: {
        'application/json': {
          schema: CreateProductSchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: ProductResponseSchema,
        },
      },
      description: 'Product created successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Bad request',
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

const updateProductRoute = createRoute({
  method: 'put',
  path: '/{id}',
  tags: ['Products'],
  summary: 'Update product',
  description: 'Update an existing product',
  request: {
    params: z.object({
      id: z.string().uuid('Invalid product ID format'),
    }),
    body: {
      content: {
        'application/json': {
          schema: UpdateProductSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: ProductResponseSchema,
        },
      },
      description: 'Product updated successfully',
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
      description: 'Product not found',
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

const deleteProductRoute = createRoute({
  method: 'delete',
  path: '/{id}',
  tags: ['Products'],
  summary: 'Delete product',
  description: 'Delete a product',
  request: {
    params: z.object({
      id: z.string().uuid('Invalid product ID format'),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            message: z.string(),
          }),
        },
      },
      description: 'Product deleted successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Invalid product ID format',
    },
    404: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Product not found',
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

// Route implementations
app.openapi(getProductsRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { tenantId, siteId, categoryId, limit = 50, offset = 0 } = c.req.valid('query');

    // Public access - no authentication required
    // Build query conditions
    const conditions = [eq(products.tenantId, tenantId)];
    
    // Add siteId filter if provided
    if (siteId) {
      conditions.push(eq(products.siteId, siteId));
    }
    
    // Add categoryId filter if provided
    if (categoryId) {
      // Validate that the category exists and belongs to the tenant (and site if provided)
      const category = await db.select()
        .from(categories)
        .where(and(
          eq(categories.id, categoryId),
          eq(categories.tenantId, tenantId),
          ...(siteId ? [eq(categories.siteId, siteId)] : [])
        ))
        .limit(1);
      
      if (category.length === 0) {
        return c.json({ error: 'Category not found or does not belong to the specified tenant/site' }, 400);
      }
      
      conditions.push(eq(products.categoryId, categoryId));
    }
    
    const allProducts = await db.select()
      .from(products)
      .where(and(...conditions))
      .limit(limit)
      .offset(offset);
    
    return c.json({ products: allProducts });
  } catch (error) {
    console.error('Error fetching products:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(getProductRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    
    // Public access - no authentication required
    const product = await db.select().from(products).where(eq(products.id, id)).limit(1);
    
    if (product.length === 0) {
      return c.json({ error: 'Product not found' }, 404);
    }
    
    return c.json({ product: product[0] });
  } catch (error) {
    console.error('Error fetching product:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(createProductRoute, async (c) => {
  try {
    // Apply authentication middleware manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const token = authHeader.substring(7);
    const user = await requireAuth(c);
    
    const db = createDb(c.env);
    const body = c.req.valid('json');
    const userTenantId = user.tenantId;
    
    // Validate that user can only create products in their own tenant
    if (body.tenantId && body.tenantId !== userTenantId) {
      return c.json({ error: 'Cannot create products for other tenants' }, 403);
    }
    
    // Determine categoryId: use provided one or default to Main
    let categoryId: string;
    
    if (body.categoryId) {
      // Validate that the provided category exists and belongs to the same tenant/site
      const category = await db.select()
        .from(categories)
        .where(and(
          eq(categories.id, body.categoryId),
          eq(categories.tenantId, userTenantId),
          eq(categories.siteId, body.siteId)
        ))
        .limit(1);
      
      if (category.length === 0) {
        return c.json({ error: 'Category not found or does not belong to this tenant/site' }, 400);
      }
      
      categoryId = body.categoryId;
    } else {
      // Default to Main category - get or create it
      const mainCategory = await getOrCreateMainCategory(db, userTenantId, body.siteId);
      if (!mainCategory) {
        return c.json({ error: 'Failed to create Main category for site' }, 500);
      }
      categoryId = mainCategory.id;
    }
    
    // Validate mainImageId if provided
    let mainImageId: string | null = null;
    if (body.mainImageId !== undefined && body.mainImageId !== null) {
      const image = await db.select()
        .from(images)
        .where(and(
          eq(images.id, body.mainImageId),
          eq(images.tenantId, userTenantId),
          eq(images.siteId, body.siteId)
        ))
        .limit(1);
      
      if (image.length === 0) {
        return c.json({ error: 'Image not found or does not belong to this tenant/site' }, 400);
      }
      mainImageId = body.mainImageId;
    }
    
    const now = Math.floor(Date.now() / 1000);
    const newProduct = {
      id: crypto.randomUUID(),
      tenantId: userTenantId,
      siteId: body.siteId,
      categoryId: categoryId,
      slug: body.slug,
      title: body.title,
      description: body.description,
      status: body.status ?? 'draft',
      mainImageId: mainImageId,
      createdAt: now,
      updatedAt: now,
    };
    
    // Create product with price
    const productToInsert = {
      ...newProduct,
      priceAmountCents: body.priceAmountCents,
      currencyCode: body.currencyCode || 'USD',
      sku: body.sku,
    };
    
    await db.insert(products).values(productToInsert);
    
    // Create inventory record if initial quantity is provided (including -1 for unlimited)
    // If initialQuantity is provided (even if 0 or -1), create inventory record
    // If undefined, don't create inventory record (inventory is optional)
    if (body.initialQuantity !== undefined) {
      const inventoryId = crypto.randomUUID();
      await db.insert(inventory).values({
        id: inventoryId,
        tenantId: userTenantId,
        siteId: body.siteId,
        productId: newProduct.id,
        quantity: body.initialQuantity,
        safetyStock: 0,
      });
    }
    
    const createdProduct = {
      ...productToInsert,
    };
    
    return c.json({ product: createdProduct }, 201);
  } catch (error) {
    console.error('Error creating product:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization') || error.message.includes('Invalid') || error.message.includes('Access denied')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(updateProductRoute, async (c) => {
  try {
    // Apply authentication middleware manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const userTenantId = user.tenantId;
    
    // Check if product exists and belongs to user's tenant
    const existingProduct = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (existingProduct.length === 0) {
      return c.json({ error: 'Product not found' }, 404);
    }
    
    const product = existingProduct[0];
    if (!product) {
      return c.json({ error: 'Product not found' }, 404);
    }
    
    // Check if product belongs to user's tenant
    if (product.tenantId !== userTenantId) {
      return c.json({ error: 'Access denied to this product' }, 403);
    }
    
    // If categoryId is being updated, validate it
    if (body.categoryId !== undefined) {
      const category = await db.select()
        .from(categories)
        .where(and(
          eq(categories.id, body.categoryId),
          eq(categories.tenantId, userTenantId),
          eq(categories.siteId, product.siteId)
        ))
        .limit(1);
      
      if (category.length === 0) {
        return c.json({ error: 'Category not found or does not belong to this tenant/site' }, 400);
      }
    }
    
    // If mainImageId is being updated, validate it and cleanup old image if needed
    if (body.mainImageId !== undefined) {
      // Get the old mainImageId before updating
      const oldMainImageId = product.mainImageId;
      
      if (body.mainImageId !== null) {
        const image = await db.select()
          .from(images)
          .where(and(
            eq(images.id, body.mainImageId),
            eq(images.tenantId, userTenantId),
            eq(images.siteId, product.siteId)
          ))
          .limit(1);
        
        if (image.length === 0) {
          return c.json({ error: 'Image not found or does not belong to this tenant/site' }, 400);
        }
      }
      
      // If the mainImageId is being changed or removed, cleanup the old image
      // (only if it's different from the new one and not null)
      if (oldMainImageId && oldMainImageId !== body.mainImageId) {
        await cleanupImageIfUnused(db, c.env, oldMainImageId);
      }
    }
    
    // Update product with timestamp
    const updateData = {
      ...body,
      updatedAt: Math.floor(Date.now() / 1000)
    };
    
    await db.update(products)
      .set(updateData)
      .where(eq(products.id, id));
    
    // Return updated product
    const updatedProduct = await db.select().from(products).where(eq(products.id, id)).limit(1);
    
    if (updatedProduct.length === 0 || !updatedProduct[0]) {
      return c.json({ error: 'Product not found after update' }, 404);
    }
    
    return c.json({ product: updatedProduct[0] });
  } catch (error) {
    console.error('Error updating product:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization') || error.message.includes('Invalid') || error.message.includes('Access denied')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(deleteProductRoute, async (c) => {
  try {
    // Apply authentication middleware manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    
    // Check if product exists and belongs to user's tenant
    const existingProduct = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (existingProduct.length === 0 || !existingProduct[0]) {
      return c.json({ error: 'Product not found' }, 404);
    }
    
    // Check if product belongs to user's tenant
    if (existingProduct[0].tenantId !== user.tenantId) {
      return c.json({ error: 'Access denied to this product' }, 403);
    }
    
    // Get image IDs BEFORE deleting the product (so we can clean them up after)
    const product = existingProduct[0];
    const mainImageId = product.mainImageId;
    
    // Get all product_images entries for this product (before cascade delete removes them)
    const productImageEntries = await db
      .select({ imageId: productImages.imageId })
      .from(productImages)
      .where(eq(productImages.productId, id));
    
    // Collect all unique image IDs to clean up later
    const imageIdsToCheck = new Set<string>();
    if (mainImageId) {
      imageIdsToCheck.add(mainImageId);
      console.log(`[Product Delete] Found mainImageId: ${mainImageId}`);
    }
    productImageEntries.forEach((entry) => {
      if (entry.imageId) {
        imageIdsToCheck.add(entry.imageId);
        console.log(`[Product Delete] Found product_images entry: ${entry.imageId}`);
      }
    });
    
    console.log(`[Product Delete] Will check ${imageIdsToCheck.size} image(s) for cleanup after product deletion`);
    
    // Delete product FIRST (this removes the references via cascade delete)
    await db.delete(products).where(eq(products.id, id));
    console.log(`[Product Delete] Product ${id} deleted from database`);
    
    // NOW clean up images (they're no longer referenced by this product)
    // This will only delete if they're not referenced by other products/sites
    const cleanupResults = await Promise.all(
      Array.from(imageIdsToCheck).map(async (imageId) => {
        const deleted = await cleanupImageIfUnused(db, c.env, imageId);
        if (deleted) {
          console.log(`[Product Delete] Successfully cleaned up image: ${imageId}`);
        } else {
          console.log(`[Product Delete] Image ${imageId} still referenced elsewhere, keeping it`);
        }
        return deleted;
      })
    );
    
    const deletedCount = cleanupResults.filter(Boolean).length;
    console.log(`[Product Delete] Cleanup complete: ${deletedCount}/${imageIdsToCheck.size} images deleted`);
    
    return c.json({ message: 'Product deleted successfully' });
  } catch (error) {
    console.error('Error deleting product:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization') || error.message.includes('Invalid') || error.message.includes('Access denied')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as products };