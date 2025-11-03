import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../../lib/database/db';
import { images } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import {
  ImageResponseSchema,
  ImagesResponseSchema,
  UploadImageQuerySchema,
  RawImageParamsSchema,
  ErrorResponseSchema,
} from '../../lib/validation/schemas';
import { authMiddleware, enforceTenantIsolation } from '../../auth/middleware/auth';
import { requireAuth } from '../../auth/helpers/auth-helper';
import { cleanupImageIfUnused, isImageReferenced } from '../../lib/images/image-cleanup';

const app = new OpenAPIHono();

// GET /raw/{id} - stream the image bytes from R2 (PUBLIC - no auth required for display)
const getRawImageRoute = createRoute({
  method: 'get',
  path: '/raw/{id}',
  tags: ['Images'],
  summary: 'Get raw image',
  description: 'Stream the raw image bytes from R2 by image id (public endpoint for image display)',
  request: { params: RawImageParamsSchema },
  responses: {
    200: {
      description: 'Raw image bytes',
      content: {
        'application/octet-stream': {
          schema: z.string().openapi({ format: 'binary' }),
        },
      },
    },
    404: { content: { 'application/json': { schema: ErrorResponseSchema } }, description: 'Not found' },
    500: { content: { 'application/json': { schema: ErrorResponseSchema } }, description: 'Internal server error' },
  },
});

// Register public raw image route FIRST (before auth middleware)
app.openapi(getRawImageRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    const found = await db.select().from(images).where(eq(images.id, id)).limit(1);
    if (found.length === 0) {
      return c.json({ error: 'Image not found' }, 404);
    }
    const meta = found[0]!;
    const env = (c.env as any)!;
    const obj = await env.ASSETS.get(meta.r2Key);
    if (!obj) {
      return c.json({ error: 'Image data not found' }, 404);
    }
    
    // Set headers for image response with CORS support
    const headers = new Headers();
    if (meta.contentType) headers.set('Content-Type', meta.contentType);
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    // CORS headers for cross-origin image display
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
    
    return new Response(obj.body, { headers, status: 200 });
  } catch (err) {
    console.error('Error fetching image:', err);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// POST / - upload an image (multipart/form-data) - REQUIRES AUTH
const uploadImageRoute = createRoute({
  method: 'post',
  path: '/',
  tags: ['Images'],
  summary: 'Upload image',
  description: 'Upload an image to R2 and store metadata in DB',
  request: {
    query: UploadImageQuerySchema, // tenantId, siteId, optional name
  },
  responses: {
    201: {
      content: {
        'application/json': { schema: ImageResponseSchema },
      },
      description: 'Image uploaded',
    },
    400: {
      content: { 'application/json': { schema: ErrorResponseSchema } },
      description: 'Bad request',
    },
    500: {
      content: { 'application/json': { schema: ErrorResponseSchema } },
      description: 'Internal server error',
    },
  },
});

// GET / - list images (by tenantId)
const listImagesRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['Images'],
  summary: 'List images',
  description: 'List images for a tenant (optionally filter by siteId)',
  request: {
    query: z.object({
      tenantId: z.string().uuid('Invalid tenant ID format'),
      siteId: z.string().uuid('Invalid site ID format').optional(),
      limit: z.string().regex(/^\d+$/).transform(Number).optional(),
      offset: z.string().regex(/^\d+$/).transform(Number).optional(),
    }),
  },
  responses: {
    200: {
      content: { 'application/json': { schema: ImagesResponseSchema } },
      description: 'List of images',
    },
    400: { content: { 'application/json': { schema: ErrorResponseSchema } }, description: 'Bad request' },
    500: { content: { 'application/json': { schema: ErrorResponseSchema } }, description: 'Internal server error' },
  },
});

app.openapi(uploadImageRoute, async (c) => {
  try {
    // Manual authentication check (OpenAPI middleware doesn't apply to OpenAPI routes)
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    const db = createDb(c.env);
    const { tenantId, siteId, name } = c.req.valid('query');
    
    // Validate tenant access
    if (tenantId !== user.tenantId) {
      return c.json({ error: 'Access denied to this tenant' }, 403);
    }

    const contentType = c.req.header('content-type') || '';
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      return c.json({ error: 'Content-Type must be multipart/form-data' }, 400);
    }

    const formData = await c.req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return c.json({ error: 'Missing file field in form-data' }, 400);
    }

    const fileName = name || file.name || 'upload';
    const id = crypto.randomUUID();
    const r2Key = `${tenantId}/${siteId}/${id}/${fileName}`;

    // Put to R2
    const env = (c.env as any)!;
    const putResult = await env.ASSETS.put(r2Key, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type || 'application/octet-stream', contentDisposition: `inline; filename="${fileName}"` },
    });

    // Insert DB row
    const now = Math.floor(Date.now() / 1000);
    const row = {
      id,
      tenantId,
      siteId,
      r2Key,
      name: fileName,
      contentType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      createdAt: now,
    };
    await db.insert(images).values(row);

    return c.json({ image: row }, 201);
  } catch (err) {
    console.error('Error uploading image:', err);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(listImagesRoute, async (c) => {
  try {
    // Manual authentication check (OpenAPI middleware doesn't apply to OpenAPI routes)
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    const db = createDb(c.env);
    const { tenantId, siteId, limit = 50, offset = 0 } = c.req.valid('query');
    
    // Validate tenant access
    if (tenantId !== user.tenantId) {
      return c.json({ error: 'Access denied to this tenant' }, 403);
    }

    const result = await db.select().from(images).where(eq(images.tenantId, tenantId)).limit(limit).offset(offset);
    const filtered = siteId ? result.filter((img) => img.siteId === siteId) : result;
    return c.json({ images: filtered }) as any;
  } catch (err) {
    console.error('Error listing images:', err);
    return c.json({ error: 'Internal server error' }, 500) as any;
  }
});

// DELETE /{id} - delete an image (only if not referenced)
const deleteImageRoute = createRoute({
  method: 'delete',
  path: '/{id}',
  tags: ['Images'],
  summary: 'Delete image',
  description: 'Delete an image if it is not referenced by any product or site logo. Only deletes if image is truly unused.',
  request: {
    params: RawImageParamsSchema,
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            message: z.string(),
            deleted: z.boolean(),
          }),
        },
      },
      description: 'Image deletion result',
    },
    400: {
      content: { 'application/json': { schema: ErrorResponseSchema } },
      description: 'Image is still in use',
    },
    404: { content: { 'application/json': { schema: ErrorResponseSchema } }, description: 'Image not found' },
    500: { content: { 'application/json': { schema: ErrorResponseSchema } }, description: 'Internal server error' },
  },
});

app.openapi(deleteImageRoute, async (c) => {
  try {
    // Manual authentication check
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    
    // Check if image exists and belongs to user's tenant
    const imageRecord = await db.select().from(images).where(eq(images.id, id)).limit(1);
    if (imageRecord.length === 0) {
      return c.json({ error: 'Image not found' }, 404);
    }
    
    const image = imageRecord[0]!;
    if (image.tenantId !== user.tenantId) {
      return c.json({ error: 'Access denied to this image' }, 403);
    }
    
    // Check if image is still referenced
    const isReferenced = await isImageReferenced(db, id);
    if (isReferenced) {
      return c.json({ 
        error: 'Cannot delete image: it is still referenced by a product or site logo' 
      }, 400);
    }
    
    // Image is not referenced, safe to delete
    const deleted = await cleanupImageIfUnused(db, c.env, id);
    
    if (deleted) {
      return c.json({ 
        message: 'Image deleted successfully',
        deleted: true 
      });
    } else {
      return c.json({ 
        message: 'Image was already deleted or deletion failed',
        deleted: false 
      });
    }
  } catch (err) {
    console.error('Error deleting image:', err);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as images };


