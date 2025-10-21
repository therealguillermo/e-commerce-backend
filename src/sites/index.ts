import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../lib/database/db';
import { sites } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { authMiddleware, enforceTenantIsolation } from '../auth/middleware/auth';

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('*', authMiddleware);
app.use('*', enforceTenantIsolation);

// Route definitions
const createSiteRoute = createRoute({
  method: 'post',
  path: '/',
  tags: ['Sites'],
  summary: 'Create site',
  description: 'Create a new site for a tenant',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            slug: z.string().min(1, 'Slug is required'),
            title: z.string().optional(),
            url: z.string().url().optional(),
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
            site: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              slug: z.string(),
              title: z.string().optional(),
              url: z.string().optional(),
              createdAt: z.number(),
            }),
          }),
        },
      },
      description: 'Site created successfully',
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
    409: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Site slug already exists',
    },
    500: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Internal server error',
    },
  },
});

// Route implementations
app.openapi(createSiteRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const body = c.req.valid('json');
    const userTenantId = c.get('userTenantId');
    
    // Check if slug already exists for this tenant
    const existingSite = await db.select()
      .from(sites)
      .where(and(
        eq(sites.tenantId, userTenantId),
        eq(sites.slug, body.slug)
      ))
      .limit(1);
    
    if (existingSite.length > 0) {
      return c.json({ error: 'Site slug already exists for this tenant' }, 409);
    }
    
    const newSite = {
      id: crypto.randomUUID(),
      tenantId: userTenantId,
      slug: body.slug,
      title: body.title || null,
      url: body.url || null,
      createdAt: Math.floor(Date.now() / 1000)
    };
    
    await db.insert(sites).values(newSite);
    
    // Convert null to undefined for the response
    const responseSite = {
      id: newSite.id,
      tenantId: newSite.tenantId,
      slug: newSite.slug,
      title: newSite.title || undefined,
      url: newSite.url || undefined,
      createdAt: newSite.createdAt
    };
    
    return c.json({ site: responseSite }, 201);
  } catch (error) {
    console.error('Error creating site:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as sites };