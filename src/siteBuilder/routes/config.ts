// src/siteBuilder/routes/config.ts
// API routes for SiteConfig management

import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { getSiteConfig, updateSiteConfig, verifySiteOwnership } from '../services/siteConfig';
import { siteConfigSchema, type SiteConfig } from '../schema.zod';
import { requireAuth } from '../../auth/helpers/auth-helper';

const app = new OpenAPIHono();

// Note: Authentication is applied manually per route (consistent with products/categories pattern)

// Route: GET /api/sites/:siteId/config
const getSiteConfigRoute = createRoute({
  method: 'get',
  path: '/sites/{siteId}/config',
  tags: ['Site Builder'],
  summary: 'Get site configuration',
  description: 'Get the SiteConfig JSON for a site. Returns default template if not set.',
  request: {
    params: z.object({
      siteId: z.string().uuid('Invalid site ID format'),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            config: siteConfigSchema,
          }),
        },
      },
      description: 'Site configuration retrieved successfully',
    },
    403: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Access denied - site does not belong to tenant',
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

// Route: PUT /api/sites/:siteId/config
const updateSiteConfigRoute = createRoute({
  method: 'put',
  path: '/sites/{siteId}/config',
  tags: ['Site Builder'],
  summary: 'Update site configuration',
  description: 'Update the SiteConfig JSON for a site. Validates with Zod before saving.',
  request: {
    params: z.object({
      siteId: z.string().uuid('Invalid site ID format'),
    }),
    body: {
      content: {
        'application/json': {
          schema: siteConfigSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            config: siteConfigSchema,
          }),
        },
      },
      description: 'Site configuration updated successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
            details: z.any().optional(),
          }),
        },
      },
      description: 'Validation error - invalid SiteConfig',
    },
    403: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Access denied - site does not belong to tenant',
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
app.openapi(getSiteConfigRoute, async (c) => {
  try {
    // Apply authentication manually (consistent with products/categories pattern)
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    const userTenantId = user.tenantId;
    
    const { siteId } = c.req.valid('param');

    // Verify site ownership
    const isOwner = await verifySiteOwnership(c.env, siteId, userTenantId);
    if (!isOwner) {
      return c.json({ error: 'Access denied - site does not belong to tenant' }, 403);
    }

    const config = await getSiteConfig(c.env, siteId, userTenantId);
    return c.json({ config });
  } catch (error) {
    console.error('Error getting site config:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(updateSiteConfigRoute, async (c) => {
  try {
    // Apply authentication manually (consistent with products/categories pattern)
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    const userTenantId = user.tenantId;
    
    const { siteId } = c.req.valid('param');
    const configData = c.req.valid('json');

    // Verify site ownership
    const isOwner = await verifySiteOwnership(c.env, siteId, userTenantId);
    if (!isOwner) {
      return c.json({ error: 'Access denied - site does not belong to tenant' }, 403);
    }

    // Update config (validation happens inside updateSiteConfig)
    const config = await updateSiteConfig(c.env, siteId, userTenantId, configData);
    return c.json({ config });
  } catch (error: any) {
    console.error('Error updating site config:', error);
    
    // If it's a Zod validation error, return 400 with details
    if (error.name === 'ZodError') {
      return c.json(
        {
          error: 'Validation error - invalid SiteConfig',
          details: error.errors,
        },
        400
      );
    }

    return c.json({ error: 'Internal server error' }, 500);
  }
});

export default app;

