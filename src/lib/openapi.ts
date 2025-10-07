import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';

// Create OpenAPI app
export const openApiApp = new OpenAPIHono();

// Health check route with OpenAPI
const healthRoute = createRoute({
  method: 'get',
  path: '/api/health',
  tags: ['Health'],
  summary: 'Health check',
  description: 'Check if the API is running',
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

// Products routes with OpenAPI
const getProductsRoute = createRoute({
  method: 'get',
  path: '/api/products',
  tags: ['Products'],
  summary: 'Get all products',
  description: 'Retrieve all products for a tenant',
  request: {
    query: z.object({
      tenantId: z.string().uuid('Invalid tenant ID format'),
      limit: z.string().regex(/^\d+$/).transform(Number).optional(),
      offset: z.string().regex(/^\d+$/).transform(Number).optional(),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            products: z.array(z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              title: z.string(),
              priceCents: z.number().int(),
              imageKey: z.string().optional(),
              published: z.boolean(),
            })),
          }),
        },
      },
      description: 'List of products',
    },
    400: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Bad request',
    },
  },
});

const getProductRoute = createRoute({
  method: 'get',
  path: '/api/products/{id}',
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
          schema: z.object({
            product: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              title: z.string(),
              priceCents: z.number().int(),
              imageKey: z.string().optional(),
              published: z.boolean(),
            }),
          }),
        },
      },
      description: 'Product details',
    },
    404: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Product not found',
    },
  },
});

const createProductRoute = createRoute({
  method: 'post',
  path: '/api/products',
  tags: ['Products'],
  summary: 'Create product',
  description: 'Create a new product',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            tenantId: z.string().uuid('Invalid tenant ID format'),
            title: z.string().min(1, 'Title is required').max(255, 'Title too long'),
            priceCents: z.number().int().min(0, 'Price must be positive'),
            imageKey: z.string().optional(),
            published: z.boolean().default(true),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: z.object({
            product: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              title: z.string(),
              priceCents: z.number().int(),
              imageKey: z.string().optional(),
              published: z.boolean(),
            }),
          }),
        },
      },
      description: 'Product created successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Bad request',
    },
  },
});

// Register routes
openApiApp.openapi(healthRoute, (c) => {
  return c.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

openApiApp.openapi(getProductsRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ products: [] });
});

openApiApp.openapi(getProductRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ product: {} });
});

openApiApp.openapi(createProductRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ product: {} });
});

// OpenAPI JSON endpoint
openApiApp.doc('/api/doc', {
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
openApiApp.get('/api/docs', (c) => {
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
