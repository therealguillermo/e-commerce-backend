import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { createDb } from './lib/database/db';
import { sql } from 'drizzle-orm';

// Import your routes here
import { products } from './products';
import { tenants } from './tenants';
import { auth } from './auth';
import { categories } from './catagories';
import { openApiApp } from './lib/openapi';

const app = new Hono();

// Middleware
app.use('*', cors());
app.use('*', logger());

// Health check
app.get('/', (c) => {
  return c.json({ 
    message: 'Shop Edge API is running!',
    timestamp: new Date().toISOString()
  });
});


// API routes
app.get('/api/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Mount your route handlers here
app.route('/api/products', products);
app.route('/api/tenants', tenants);
app.route('/api/auth', auth);
app.route('/api/categories', categories);

// Mount OpenAPI documentation
app.route('/', openApiApp);

export default app;
