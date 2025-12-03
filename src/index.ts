import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { createDb } from './lib/database/db';
import { sql } from 'drizzle-orm';

// Import your routes here
import { products } from './products';
import { tenants } from './tenants';
import { auth } from './auth';
import { categories } from './catagories';
import { images } from './images';
import { sites } from './sites';
import { orders } from './orders';
import { payments, webhooks, finance } from './payments';
import { inventory } from './inventory';
import { tenantSettings } from './tenants/routes/tenant-settings';
import { showcases } from './showcases/routes/showcases';
import { authMiddleware } from './auth/middleware/auth';
import siteBuilderConfig from './siteBuilder/routes/config';
import siteBuilderChat from './siteBuilder/routes/chat';
import siteBuilderPreview from './siteBuilder/routes/preview';
import siteBuilderStorefront from './siteBuilder/routes/storefront';

const app = new OpenAPIHono();

// Middleware
app.use('*', cors());
app.use('*', logger());

// Route definitions
const healthRoute = createRoute({
  method: 'get',
  path: '/api/health',
  tags: ['Health'],
  summary: 'Health check',
  description: 'Check if the API is running and healthy',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            status: z.literal('ok'),
            timestamp: z.string().datetime(),
          }),
        },
      },
      description: 'API is healthy',
    },
  },
});

const rootRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['Health'],
  summary: 'API root',
  description: 'Get basic API information',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            message: z.string(),
            timestamp: z.string().datetime(),
          }),
        },
      },
      description: 'API information',
    },
  },
});

// Health check
app.openapi(rootRoute, (c) => {
  return c.json({ 
    message: 'Shop Edge API is running!',
    timestamp: new Date().toISOString()
  });
});

// API routes
app.openapi(healthRoute, (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Mount your route handlers here
app.route('/api/products', products);
app.route('/api/tenants', tenants);
app.route('/api/auth', auth);
app.route('/api/categories', categories);
app.route('/api/images', images);
app.route('/api/sites', sites);
app.route('/api/orders', orders);
app.route('/api/inventory', inventory);
app.route('/api', payments);
app.route('/api/webhooks', webhooks);
app.route('/api/finance', finance);
app.route('/api', tenantSettings);
app.route('/api/showcases', showcases);

// Site Builder routes
app.route('/api', siteBuilderConfig);
app.route('/api', siteBuilderChat);
app.route('/api', siteBuilderPreview);
app.route('/', siteBuilderStorefront); // Public storefront routes

// Authentication middleware is applied at the route level

// OpenAPI documentation
app.doc('/api/doc', {
  openapi: '3.0.0',
  info: {
    version: '1.0.0',
    title: 'Shop Edge API',
    description: 'E-commerce API built with Hono, D1, and Cloudflare Workers',
  },
  servers: [
    {
      url: 'http://localhost:8787',
      description: 'Development server',
    },
  ],
});

// Swagger UI endpoint
app.get('/api/docs', (c) => {
  return c.html(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Shop Edge API Documentation</title>
        <link rel="stylesheet" type="text/css" href="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui.css" />
      </head>
      <body>
        <div id="swagger-ui"></div>
        <script src="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui-bundle.js"></script>
        <script>
          SwaggerUIBundle({
            url: '/api/doc',
            dom_id: '#swagger-ui',
            presets: [
              SwaggerUIBundle.presets.apis,
              SwaggerUIBundle.presets.standalone
            ]
          });
        </script>
      </body>
    </html>
  `);
});

export default app;
