import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';

// Import your routes here
import { products } from './routes/products';
import { openApiApp } from './lib/openapi';
// import { tenants } from './routes/tenants';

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
// app.route('/api/tenants', tenants);

// Mount OpenAPI documentation
app.route('/', openApiApp);

export default app;
