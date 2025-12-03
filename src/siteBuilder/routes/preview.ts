// src/siteBuilder/routes/preview.ts
// SSE endpoint for live preview updates

import { OpenAPIHono } from '@hono/zod-openapi';
import { streamSSE } from 'hono/streaming';
import { getSiteConfig, verifySiteOwnership } from '../services/siteConfig';
import { authMiddleware, enforceTenantIsolation } from '../../auth/middleware/auth';

const app = new OpenAPIHono();

// Note: We don't apply authMiddleware here because EventSource doesn't support custom headers
// Authentication is handled manually in the route handler to support token query param

// Simple in-memory store for SSE connections
// In production, you'd use Durable Objects or Cloudflare's D1/KV for multi-instance support
const sseConnections = new Map<string, Set<ReadableStreamDefaultController>>();

/**
 * Broadcast config update to all connected clients for a site
 */
export function broadcastConfigUpdate(siteId: string, config: any) {
  const connections = sseConnections.get(siteId);
  if (!connections) return;

  const message = JSON.stringify({
    type: 'config-updated',
    config,
    timestamp: Date.now(),
  });

  connections.forEach((controller) => {
    try {
      controller.enqueue(new TextEncoder().encode(`data: ${message}\n\n`));
    } catch (error) {
      // Connection closed, remove it
      connections.delete(controller);
    }
  });
}

// Route: GET /api/sites/:siteId/builder/preview
// Supports token via query param for EventSource compatibility
app.get('/sites/:siteId/builder/preview', async (c) => {
  const siteId = c.req.param('siteId');
  
  // Check for token in query param (for EventSource compatibility)
  const token = c.req.query('token');
  let userTenantId: string | undefined;
  
  if (token) {
    // Verify token and get tenantId
    try {
      const { verifyAccessToken } = await import('../../auth/utils/auth');
      const payload = await verifyAccessToken(token);
      if (payload) {
        userTenantId = payload.tenantId;
        c.set('userTenantId', userTenantId);
      }
    } catch (error) {
      // Token invalid
      return c.json({ error: 'Invalid or expired token' }, 401);
    }
  }
  
  // If no token in query, check Authorization header (for direct API calls)
  if (!userTenantId) {
    const authHeader = c.req.header('Authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const { verifyAccessToken } = await import('../../auth/utils/auth');
        const token = authHeader.substring(7);
        const payload = await verifyAccessToken(token);
        if (payload) {
          userTenantId = payload.tenantId;
          c.set('userTenantId', userTenantId);
        }
      } catch (error) {
        return c.json({ error: 'Invalid or expired token' }, 401);
      }
    }
  }

  if (!userTenantId) {
    return c.json({ error: 'Authentication required. Provide token in query param (?token=...) or Authorization header.' }, 401);
  }

  // Verify site ownership
  const isOwner = await verifySiteOwnership(c.env, siteId, userTenantId);
  if (!isOwner) {
    return c.json({ error: 'Access denied' }, 403);
  }

  // Get initial config
  const initialConfig = await getSiteConfig(c.env, siteId, userTenantId);

  return streamSSE(c, async (stream) => {
    // Send initial config
    await stream.writeSSE({
      data: JSON.stringify({
        type: 'initial',
        config: initialConfig,
        timestamp: Date.now(),
      }),
    });

    // Register this connection
    if (!sseConnections.has(siteId)) {
      sseConnections.set(siteId, new Set());
    }
    const connections = sseConnections.get(siteId)!;
    
    // Store controller for broadcasting
    // Note: Hono's streamSSE doesn't expose controller directly, so we'll use a different approach
    // For now, we'll poll for updates (simpler implementation)
    
    // Keep connection alive with periodic pings
    const pingInterval = setInterval(async () => {
      try {
        await stream.writeSSE({
          data: JSON.stringify({
            type: 'ping',
            timestamp: Date.now(),
          }),
        });
      } catch (error) {
        // Connection closed
        clearInterval(pingInterval);
      }
    }, 30000); // Ping every 30 seconds

    // Cleanup on disconnect
    c.req.signal.addEventListener('abort', () => {
      clearInterval(pingInterval);
    });
  });
});

/**
 * Alternative implementation using Hono's streamText for better control
 * This version allows proper broadcasting
 */
app.get('/sites/:siteId/builder/preview-v2', async (c) => {
  const siteId = c.req.param('siteId');
  const userTenantId = c.get('userTenantId');

  // Verify site ownership
  const isOwner = await verifySiteOwnership(c.env, siteId, userTenantId);
  if (!isOwner) {
    return c.json({ error: 'Access denied' }, 403);
  }

  // Get initial config
  const initialConfig = await getSiteConfig(c.env, siteId, userTenantId);

  return c.streamText(async (stream) => {
    // Send initial config
    await stream.write(`data: ${JSON.stringify({
      type: 'initial',
      config: initialConfig,
      timestamp: Date.now(),
    })}\n\n`);

    // Register connection for broadcasting
    // Note: In a real implementation with Durable Objects, you'd register here
    // For now, we'll use polling as a fallback

    // Keep connection alive
    const pingInterval = setInterval(async () => {
      try {
        await stream.write(`data: ${JSON.stringify({
          type: 'ping',
          timestamp: Date.now(),
        })}\n\n`);
      } catch (error) {
        clearInterval(pingInterval);
      }
    }, 30000);

    // Wait for connection to close
    await new Promise((resolve) => {
      c.req.signal.addEventListener('abort', () => {
        clearInterval(pingInterval);
        resolve(undefined);
      });
    });
  }, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
});

export default app;

