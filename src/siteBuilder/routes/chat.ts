// src/siteBuilder/routes/chat.ts
// AI chat endpoint for site builder

import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { generateSiteConfig } from '../services/ai';
import { getSiteConfig, updateSiteConfig, verifySiteOwnership } from '../services/siteConfig';
import { authMiddleware, enforceTenantIsolation } from '../../auth/middleware/auth';
import { createDb } from '../../lib/database/db';
import { products, categories } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { broadcastConfigUpdate } from './preview';
import { chatRateLimit } from '../middleware/rateLimit';

const app = new OpenAPIHono();

// Apply authentication middleware
app.use('*', authMiddleware);
app.use('*', enforceTenantIsolation);
// Apply rate limiting to chat endpoint
app.use('*', chatRateLimit);

// Route: POST /api/sites/:siteId/builder/chat
const chatRoute = createRoute({
  method: 'post',
  path: '/sites/{siteId}/builder/chat',
  tags: ['Site Builder'],
  summary: 'AI chat for site builder',
  description: 'Send a prompt to AI to generate or modify SiteConfig. Returns updated config.',
  request: {
    params: z.object({
      siteId: z.string().uuid('Invalid site ID format'),
    }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            prompt: z.string().min(1, 'Prompt cannot be empty'),
            conversationHistory: z
              .array(
                z.object({
                  role: z.enum(['user', 'assistant']),
                  content: z.string(),
                })
              )
              .optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            config: z.any(), // SiteConfig schema
            message: z.string(),
            reasoning: z.string().optional(),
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
      description: 'Bad request - invalid prompt or AI error',
    },
    403: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Access denied',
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

// Route implementation
app.openapi(chatRoute, async (c) => {
  try {
    const { siteId } = c.req.valid('param');
    const { prompt, conversationHistory } = c.req.valid('json');
    const userTenantId = c.get('userTenantId');

    // Verify site ownership
    const isOwner = await verifySiteOwnership(c.env, siteId, userTenantId);
    if (!isOwner) {
      return c.json({ error: 'Access denied - site does not belong to tenant' }, 403);
    }

    // Get current config
    const currentConfig = await getSiteConfig(c.env, siteId, userTenantId);

    // Get site metadata for context
    const db = createDb(c.env);
    const siteProducts = await db
      .select()
      .from(products)
      .where(eq(products.siteId, siteId))
      .limit(1000); // Get count

    const siteCategories = await db
      .select()
      .from(categories)
      .where(eq(categories.siteId, siteId))
      .limit(1000); // Get count

    // Call AI service
    const aiResponse = await generateSiteConfig(
      {
        currentConfig,
        userPrompt: prompt,
        conversationHistory,
        siteMetadata: {
          siteId,
          tenantId: userTenantId,
          productCount: siteProducts.length,
          categoryCount: siteCategories.length,
        },
      },
      c.env
    );

    // Save updated config
    const updatedConfig = await updateSiteConfig(
      c.env,
      siteId,
      userTenantId,
      aiResponse.config
    );

    // Broadcast update to SSE clients
    broadcastConfigUpdate(siteId, updatedConfig);

    return c.json({
      config: updatedConfig,
      message: aiResponse.message,
      reasoning: aiResponse.reasoning,
    });
  } catch (error: any) {
    console.error('Error in AI chat:', error);

    // Handle specific error types
    if (error.message?.includes('OPENAI_API_KEY')) {
      return c.json(
        {
          error: 'AI service not configured. Please set OPENAI_API_KEY in environment variables.',
        },
        500
      );
    }

    if (error.name === 'ZodError') {
      return c.json(
        {
          error: 'AI returned invalid configuration',
          details: error.errors,
        },
        400
      );
    }

    return c.json(
      {
        error: error.message || 'Internal server error',
      },
      500
    );
  }
});

export default app;

