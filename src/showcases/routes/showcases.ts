import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../../lib/database/db';
import { showcases, images, sites } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { 
  CreateShowcaseSchema, 
  UpdateShowcaseSchema, 
  GetShowcaseQuerySchema,
  ShowcaseResponseSchema,
  ErrorResponseSchema 
} from '../../lib/validation/schemas';
import { requireAuth } from '../../auth/helpers/auth-helper';

const app = new OpenAPIHono();

// Note: Authentication middleware is applied per route
// GET routes are public, write operations require authentication

// Route definitions
const getShowcaseRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['Showcases'],
  summary: 'Get showcase',
  description: 'Retrieve the showcase for a site (each site has one showcase)',
  request: {
    query: GetShowcaseQuerySchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: ShowcaseResponseSchema,
        },
      },
      description: 'Showcase details',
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
      description: 'Showcase not found',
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

const getShowcaseByIdRoute = createRoute({
  method: 'get',
  path: '/{id}',
  tags: ['Showcases'],
  summary: 'Get showcase by ID',
  description: 'Retrieve a showcase by its ID',
  request: {
    params: z.object({
      id: z.string().uuid('Invalid showcase ID format'),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: ShowcaseResponseSchema,
        },
      },
      description: 'Showcase details',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Invalid showcase ID format',
    },
    404: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Showcase not found',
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

const createShowcaseRoute = createRoute({
  method: 'post',
  path: '/',
  tags: ['Showcases'],
  summary: 'Create showcase',
  description: 'Create a showcase for a site (each site can only have one showcase)',
  request: {
    body: {
      content: {
        'application/json': {
          schema: CreateShowcaseSchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: ShowcaseResponseSchema,
        },
      },
      description: 'Showcase created successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Bad request',
    },
    409: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Showcase already exists for this site',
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

const updateShowcaseRoute = createRoute({
  method: 'put',
  path: '/{id}',
  tags: ['Showcases'],
  summary: 'Update showcase',
  description: 'Update an existing showcase',
  request: {
    params: z.object({
      id: z.string().uuid('Invalid showcase ID format'),
    }),
    body: {
      content: {
        'application/json': {
          schema: UpdateShowcaseSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: ShowcaseResponseSchema,
        },
      },
      description: 'Showcase updated successfully',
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
      description: 'Showcase not found',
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

const deleteShowcaseRoute = createRoute({
  method: 'delete',
  path: '/{id}',
  tags: ['Showcases'],
  summary: 'Delete showcase',
  description: 'Delete a showcase',
  request: {
    params: z.object({
      id: z.string().uuid('Invalid showcase ID format'),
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
      description: 'Showcase deleted successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Invalid showcase ID format',
    },
    404: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Showcase not found',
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
app.openapi(getShowcaseRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { siteId } = c.req.valid('query');

    // Public access - no authentication required
    const showcase = await db.select()
      .from(showcases)
      .where(eq(showcases.siteId, siteId))
      .limit(1);
    
    if (showcase.length === 0) {
      return c.json({ error: 'Showcase not found' }, 404);
    }
    
    return c.json({ showcase: showcase[0] });
  } catch (error) {
    console.error('Error fetching showcase:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(getShowcaseByIdRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    
    // Public access - no authentication required
    const showcase = await db.select()
      .from(showcases)
      .where(eq(showcases.id, id))
      .limit(1);
    
    if (showcase.length === 0) {
      return c.json({ error: 'Showcase not found' }, 404);
    }
    
    return c.json({ showcase: showcase[0] });
  } catch (error) {
    console.error('Error fetching showcase:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(createShowcaseRoute, async (c) => {
  try {
    // Apply authentication middleware manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    
    const db = createDb(c.env);
    const body = c.req.valid('json');
    const userTenantId = user.tenantId;
    
    // Verify site exists and belongs to user's tenant
    const site = await db.select()
      .from(sites)
      .where(and(
        eq(sites.id, body.siteId),
        eq(sites.tenantId, userTenantId)
      ))
      .limit(1);
    
    if (site.length === 0) {
      return c.json({ error: 'Site not found or does not belong to this tenant' }, 400);
    }
    
    // Check if showcase already exists for this site
    const existingShowcase = await db.select()
      .from(showcases)
      .where(eq(showcases.siteId, body.siteId))
      .limit(1);
    
    if (existingShowcase.length > 0) {
      return c.json({ error: 'Showcase already exists for this site' }, 409);
    }
    
    // Validate that all image IDs exist and belong to the same tenant/site
    if (body.imageIds && body.imageIds.length > 0) {
      const imageRecords = await db.select()
        .from(images)
        .where(and(
          eq(images.tenantId, userTenantId),
          eq(images.siteId, body.siteId)
        ));
      
      const validImageIds = new Set(imageRecords.map(img => img.id));
      const invalidImageIds = body.imageIds.filter(id => !validImageIds.has(id));
      
      if (invalidImageIds.length > 0) {
        return c.json({ error: `Invalid image IDs: ${invalidImageIds.join(', ')}` }, 400);
      }
    }
    
    const now = Math.floor(Date.now() / 1000);
    const newShowcase = {
      id: crypto.randomUUID(),
      tenantId: userTenantId,
      siteId: body.siteId,
      imageIds: body.imageIds || [],
      createdAt: now,
      updatedAt: now,
    };
    
    await db.insert(showcases).values(newShowcase);
    
    return c.json({ showcase: newShowcase }, 201);
  } catch (error) {
    console.error('Error creating showcase:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization') || error.message.includes('Invalid') || error.message.includes('Access denied')) {
        return c.json({ error: error.message }, 401);
      }
      // Check for unique constraint violation
      if (error.message.includes('UNIQUE constraint failed') || error.message.includes('unique')) {
        return c.json({ error: 'Showcase already exists for this site' }, 409);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(updateShowcaseRoute, async (c) => {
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
    
    // Check if showcase exists and belongs to user's tenant
    const existingShowcase = await db.select()
      .from(showcases)
      .where(and(
        eq(showcases.id, id),
        eq(showcases.tenantId, userTenantId)
      ))
      .limit(1);
    
    if (existingShowcase.length === 0) {
      return c.json({ error: 'Showcase not found' }, 404);
    }
    
    const currentShowcase = existingShowcase[0];
    
    // If imageIds is being updated, validate that all image IDs exist and belong to the same tenant/site
    if (body.imageIds !== undefined) {
      const imageRecords = await db.select()
        .from(images)
        .where(and(
          eq(images.tenantId, userTenantId),
          eq(images.siteId, currentShowcase.siteId)
        ));
      
      const validImageIds = new Set(imageRecords.map(img => img.id));
      const invalidImageIds = body.imageIds.filter(id => !validImageIds.has(id));
      
      if (invalidImageIds.length > 0) {
        return c.json({ error: `Invalid image IDs: ${invalidImageIds.join(', ')}` }, 400);
      }
    }
    
    // Update showcase
    const updateData: any = {
      updatedAt: Math.floor(Date.now() / 1000),
    };
    
    if (body.imageIds !== undefined) {
      updateData.imageIds = body.imageIds;
    }
    
    await db.update(showcases)
      .set(updateData)
      .where(eq(showcases.id, id));
    
    // Return updated showcase
    const updatedShowcase = await db.select().from(showcases).where(eq(showcases.id, id)).limit(1);
    
    return c.json({ showcase: updatedShowcase[0] });
  } catch (error) {
    console.error('Error updating showcase:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization') || error.message.includes('Invalid') || error.message.includes('Access denied')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(deleteShowcaseRoute, async (c) => {
  try {
    // Apply authentication middleware manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    const userTenantId = user.tenantId;
    
    // Check if showcase exists and belongs to user's tenant
    const existingShowcase = await db.select()
      .from(showcases)
      .where(and(
        eq(showcases.id, id),
        eq(showcases.tenantId, userTenantId)
      ))
      .limit(1);
    
    if (existingShowcase.length === 0) {
      return c.json({ error: 'Showcase not found' }, 404);
    }
    
    // Delete showcase
    await db.delete(showcases).where(eq(showcases.id, id));
    
    return c.json({ message: 'Showcase deleted successfully' });
  } catch (error) {
    console.error('Error deleting showcase:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization') || error.message.includes('Invalid') || error.message.includes('Access denied')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as showcases };

