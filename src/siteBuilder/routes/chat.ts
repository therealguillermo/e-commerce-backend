// src/siteBuilder/routes/chat.ts
// AI chat endpoint for site builder

import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { generateSiteConfig } from '../services/ai';
import { getSiteConfig, updateSiteConfig, verifySiteOwnership } from '../services/siteConfig';
import { requireAuth } from '../../auth/helpers/auth-helper';
import { createDb } from '../../lib/database/db';
import { products, categories } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { broadcastConfigUpdate } from './preview';

const app = new OpenAPIHono();

// Note: Authentication is applied manually per route (consistent with products/categories pattern)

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
    503: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
            details: z.string().optional(),
          }),
        },
      },
      description: 'Service unavailable - OpenAI quota exceeded',
    },
  },
});

// Route implementation
app.openapi(chatRoute, async (c) => {
  try {
    // Apply authentication manually (consistent with products/categories pattern)
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    const userTenantId = user.tenantId;
    
    // Note: Rate limiting removed for now to match manual auth pattern
    // Can be re-added later if needed using inline rate limit check
    
    const { siteId } = c.req.valid('param');
    const { prompt, conversationHistory } = c.req.valid('json');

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
        ...(conversationHistory && { conversationHistory }),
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

    // Handle OpenAI quota/billing errors
    if (error.message?.includes('insufficient_quota') || error.message?.includes('429')) {
      return c.json(
        {
          error: 'OpenAI API quota exceeded. Please check your OpenAI account billing and add credits.',
          details: 'Visit https://platform.openai.com/account/billing to add payment method or credits.',
        },
        503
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

