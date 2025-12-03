import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../lib/database/db';
import { sites, categories } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { authMiddleware, enforceTenantIsolation } from '../auth/middleware/auth';

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('*', authMiddleware);
app.use('*', enforceTenantIsolation);

// Route definitions
const listSitesRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['Sites'],
  summary: 'List sites',
  description: 'List all sites for the authenticated tenant',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            sites: z.array(z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              slug: z.string(),
              title: z.string().nullable().optional(),
              url: z.string().nullable().optional(),
              createdAt: z.number(),
            }))
          })
        }
      },
      description: 'List of sites'
    },
    500: {
      content: {
        'application/json': {
          schema: z.object({ error: z.string() })
        }
      },
      description: 'Internal server error'
    }
  }
});

const getSiteRoute = createRoute({
  method: 'get',
  path: '/{id}',
  tags: ['Sites'],
  summary: 'Get site',
  description: 'Get a single site by ID for the authenticated tenant',
  request: {
    params: z.object({ id: z.string().uuid('Invalid site ID format') })
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            site: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              slug: z.string(),
              title: z.string().nullable().optional(),
              url: z.string().nullable().optional(),
              createdAt: z.number(),
            })
          })
        }
      },
      description: 'Site details'
    },
    404: {
      content: {
        'application/json': {
          schema: z.object({ error: z.string() })
        }
      },
      description: 'Site not found'
    },
    500: {
      content: {
        'application/json': {
          schema: z.object({ error: z.string() })
        }
      },
      description: 'Internal server error'
    }
  }
});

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

const updateSiteRoute = createRoute({
  method: 'put',
  path: '/{id}',
  tags: ['Sites'],
  summary: 'Update site',
  description: 'Update a site owned by the authenticated tenant (owner only)',
  request: {
    params: z.object({ id: z.string().uuid('Invalid site ID format') }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            slug: z.string().min(1).optional(),
            title: z.string().nullable().optional(),
            url: z.string().url().nullable().optional(),
          })
        }
      }
    }
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            site: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              slug: z.string(),
              title: z.string().nullable().optional(),
              url: z.string().nullable().optional(),
              createdAt: z.number(),
            })
          })
        }
      },
      description: 'Site updated successfully'
    },
    403: {
      content: { 'application/json': { schema: z.object({ error: z.string() }) } },
      description: 'Insufficient permissions'
    },
    404: {
      content: { 'application/json': { schema: z.object({ error: z.string() }) } },
      description: 'Site not found'
    },
    409: {
      content: { 'application/json': { schema: z.object({ error: z.string() }) } },
      description: 'Site slug already exists'
    },
    500: {
      content: { 'application/json': { schema: z.object({ error: z.string() }) } },
      description: 'Internal server error'
    }
  }
});

const deleteSiteRoute = createRoute({
  method: 'delete',
  path: '/{id}',
  tags: ['Sites'],
  summary: 'Delete site',
  description: 'Delete a site owned by the authenticated tenant (owner only)',
  request: {
    params: z.object({ id: z.string().uuid('Invalid site ID format') })
  },
  responses: {
    200: {
      content: { 'application/json': { schema: z.object({ message: z.string() }) } },
      description: 'Site deleted successfully'
    },
    403: {
      content: { 'application/json': { schema: z.object({ error: z.string() }) } },
      description: 'Insufficient permissions'
    },
    404: {
      content: { 'application/json': { schema: z.object({ error: z.string() }) } },
      description: 'Site not found'
    },
    500: {
      content: { 'application/json': { schema: z.object({ error: z.string() }) } },
      description: 'Internal server error'
    }
  }
});

// Route implementations
app.openapi(listSitesRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const userTenantId = c.get('userTenantId');

    const rows = await db.select().from(sites).where(eq(sites.tenantId, userTenantId));
    return c.json({ sites: rows });
  } catch (error) {
    console.error('Error listing sites:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(getSiteRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const userTenantId = c.get('userTenantId');
    const { id } = c.req.valid('param');

    const found = await db.select().from(sites).where(eq(sites.id, id)).limit(1);
    if (found.length === 0 || found[0].tenantId !== userTenantId) {
      return c.json({ error: 'Site not found' }, 404);
    }
    return c.json({ site: found[0] });
  } catch (error) {
    console.error('Error getting site:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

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
    
    // Insert the site first
    await db.insert(sites).values(newSite);
    
    // Seed default site config template
    try {
      const { updateSiteConfig } = await import('../siteBuilder/services/siteConfig');
      const { minimalStoreTemplate } = await import('../siteBuilder/templates');
      const defaultConfig = minimalStoreTemplate();
      await updateSiteConfig(c.env, newSite.id, userTenantId, defaultConfig);
    } catch (configError) {
      // Log but don't fail site creation if config seeding fails
      console.error('Failed to seed site config:', configError);
    }
    
    // Create default "Main" category for the site
    // Note: We use sequential inserts instead of transactions because 
    // Cloudflare D1 local mode doesn't support SQL transactions via Drizzle
    const defaultCategory = {
      id: crypto.randomUUID(),
      tenantId: userTenantId,
      siteId: newSite.id,
      slug: 'main',
      name: 'Main',
      parentId: null,
    };
    
    try {
      await db.insert(categories).values(defaultCategory);
    } catch (categoryError) {
      // If category creation fails, attempt to clean up the site
      // This is best-effort; if cleanup fails, the site will exist without Main category
      // which will be auto-created on first product creation
      try {
        await db.delete(sites).where(eq(sites.id, newSite.id));
      } catch (cleanupError) {
        console.error('Failed to cleanup site after category creation failure:', cleanupError);
      }
      throw categoryError; // Re-throw the original error
    }
    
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

app.openapi(updateSiteRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const userTenantId = c.get('userTenantId');
    const user = c.get('user');
    if (!user || user.role !== 'owner') {
      return c.json({ error: 'Insufficient permissions' }, 403);
    }

    const { id } = c.req.valid('param');
    const body = c.req.valid('json');

    const existing = await db.select().from(sites).where(eq(sites.id, id)).limit(1);
    if (existing.length === 0 || existing[0].tenantId !== userTenantId) {
      return c.json({ error: 'Site not found' }, 404);
    }

    if (body.slug && body.slug !== existing[0].slug) {
      const conflict = await db
        .select()
        .from(sites)
        .where(and(eq(sites.tenantId, userTenantId), eq(sites.slug, body.slug)))
        .limit(1);
      if (conflict.length > 0 && conflict[0].id !== id) {
        return c.json({ error: 'Site slug already exists for this tenant' }, 409);
      }
    }

    await db
      .update(sites)
      .set({
        slug: body.slug ?? existing[0].slug,
        title: body.title === undefined ? existing[0].title : body.title,
        url: body.url === undefined ? existing[0].url : body.url,
      })
      .where(eq(sites.id, id));

    const updated = await db.select().from(sites).where(eq(sites.id, id)).limit(1);
    return c.json({ site: updated[0] });
  } catch (error) {
    console.error('Error updating site:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(deleteSiteRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const userTenantId = c.get('userTenantId');
    const user = c.get('user');
    if (!user || user.role !== 'owner') {
      return c.json({ error: 'Insufficient permissions' }, 403);
    }

    const { id } = c.req.valid('param');
    const existing = await db.select().from(sites).where(eq(sites.id, id)).limit(1);
    if (existing.length === 0 || existing[0].tenantId !== userTenantId) {
      return c.json({ error: 'Site not found' }, 404);
    }

    await db.delete(sites).where(eq(sites.id, id));
    return c.json({ message: 'Site deleted successfully' });
  } catch (error) {
    console.error('Error deleting site:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as sites };