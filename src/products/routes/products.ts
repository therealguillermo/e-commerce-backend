import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { createDb } from '../../lib/database/db';
import { products } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { 
  CreateProductSchema, 
  UpdateProductSchema, 
  GetProductsQuerySchema,
  ProductResponseSchema,
  ProductsResponseSchema,
  ErrorResponseSchema 
} from '../../lib/validation/schemas';

const app = new Hono();

// Get all products for a tenant
app.get('/', 
  zValidator('query', GetProductsQuerySchema),
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId, limit = 50, offset = 0 } = c.req.valid('query');

      const allProducts = await db.select()
        .from(products)
        .where(eq(products.tenantId, tenantId))
        .limit(limit)
        .offset(offset);
      
      return c.json({ products: allProducts });
    } catch (error) {
      console.error('Error fetching products:', error);
      return c.json({ error: 'Internal server error' }, 500);
    }
  }
);

// Get a single product
app.get('/:id', async (c) => {
  try {
    const db = createDb(c.env);
    const id = c.req.param('id');
    
    // Validate UUID format
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return c.json({ error: 'Invalid product ID format' }, 400);
    }
    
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

// Update a product
app.put('/:id', 
  zValidator('json', UpdateProductSchema),
  async (c) => {
    try {
      const db = createDb(c.env);
      const id = c.req.param('id');
      const body = c.req.valid('json');
      
      // Validate UUID format
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return c.json({ error: 'Invalid product ID format' }, 400);
      }
      
      // Check if product exists
      const existingProduct = await db.select().from(products).where(eq(products.id, id)).limit(1);
      if (existingProduct.length === 0) {
        return c.json({ error: 'Product not found' }, 404);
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
      
      return c.json({ product: updatedProduct[0] });
    } catch (error) {
      console.error('Error updating product:', error);
      return c.json({ error: 'Internal server error' }, 500);
    }
  }
);

// Delete a product
app.delete('/:id', async (c) => {
  try {
    const db = createDb(c.env);
    const id = c.req.param('id');
    
    // Validate UUID format
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return c.json({ error: 'Invalid product ID format' }, 400);
    }
    
    // Check if product exists
    const existingProduct = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (existingProduct.length === 0) {
      return c.json({ error: 'Product not found' }, 404);
    }
    
    // Delete product
    await db.delete(products).where(eq(products.id, id));
    
    return c.json({ message: 'Product deleted successfully' });
  } catch (error) {
    console.error('Error deleting product:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Create a new product
app.post('/', 
  zValidator('json', CreateProductSchema),
  async (c) => {
    try {
      const db = createDb(c.env);
      const body = c.req.valid('json');
      
      const now = Math.floor(Date.now() / 1000);
      const newProduct = {
        id: crypto.randomUUID(),
        tenantId: body.tenantId,
        siteId: body.siteId,
        slug: body.slug,
        title: body.title,
        description: body.description,
        status: body.status ?? 'draft',
        createdAt: now,
        updatedAt: now,
      };
      
      await db.insert(products).values(newProduct);
      
      return c.json({ product: newProduct }, 201);
    } catch (error) {
      console.error('Error creating product:', error);
      return c.json({ error: 'Internal server error' }, 500);
    }
  }
);

export { app as products };
