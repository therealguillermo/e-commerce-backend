import { Hono } from 'hono';
import { createDb } from '../lib/db';
import { products } from '../db/schema';
import { eq } from 'drizzle-orm';

const app = new Hono();

// Get all products for a tenant
app.get('/', async (c) => {
  try {
    const db = createDb(c.env);
    const tenantId = c.req.query('tenantId');
    
    if (!tenantId) {
      return c.json({ error: 'tenantId is required' }, 400);
    }

    const allProducts = await db.select().from(products).where(eq(products.tenantId, tenantId));
    
    return c.json({ products: allProducts });
  } catch (error) {
    console.error('Error fetching products:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Get a single product
app.get('/:id', async (c) => {
  try {
    const db = createDb(c.env);
    const id = c.req.param('id');
    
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

// Create a new product
app.post('/', async (c) => {
  try {
    const db = createDb(c.env);
    const body = await c.req.json();
    
    const newProduct = {
      id: crypto.randomUUID(),
      tenantId: body.tenantId,
      title: body.title,
      priceCents: body.priceCents,
      imageKey: body.imageKey,
      published: body.published ?? true,
    };
    
    await db.insert(products).values(newProduct);
    
    return c.json({ product: newProduct }, 201);
  } catch (error) {
    console.error('Error creating product:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as products };
