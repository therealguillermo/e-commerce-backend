// src/siteBuilder/middleware/rateLimit.ts
// Rate limiting middleware for AI chat endpoint

import type { Context, Next } from 'hono';

interface RateLimitStore {
  [key: string]: {
    count: number;
    resetAt: number;
  };
}

// In-memory store (for single instance)
// For production with multiple instances, use Cloudflare KV or Durable Objects
const rateLimitStore: RateLimitStore = {};

/**
 * Rate limiting middleware
 * Limits requests per IP/user per time window
 */
export function rateLimit(options: {
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Max requests per window
  keyGenerator?: (c: Context) => string; // Custom key generator
}) {
  const { windowMs, maxRequests, keyGenerator } = options;

  return async (c: Context, next: Next) => {
    // Generate key (default: IP address)
    const key = keyGenerator
      ? keyGenerator(c)
      : c.req.header('cf-connecting-ip') || 
        c.req.header('x-forwarded-for')?.split(',')[0] || 
        'unknown';

    const now = Date.now();
    const record = rateLimitStore[key];

    // Check if record exists and is still valid
    if (record && record.resetAt > now) {
      // Increment count
      record.count++;

      // Check if limit exceeded
      if (record.count > maxRequests) {
        const retryAfter = Math.ceil((record.resetAt - now) / 1000);
        return c.json(
          {
            error: 'Rate limit exceeded',
            retryAfter,
          },
          429,
          {
            'Retry-After': retryAfter.toString(),
            'X-RateLimit-Limit': maxRequests.toString(),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': new Date(record.resetAt).toISOString(),
          }
        );
      }

      // Add rate limit headers
      c.header('X-RateLimit-Limit', maxRequests.toString());
      c.header('X-RateLimit-Remaining', (maxRequests - record.count).toString());
      c.header('X-RateLimit-Reset', new Date(record.resetAt).toISOString());
    } else {
      // Create new record or reset expired one
      rateLimitStore[key] = {
        count: 1,
        resetAt: now + windowMs,
      };

      c.header('X-RateLimit-Limit', maxRequests.toString());
      c.header('X-RateLimit-Remaining', (maxRequests - 1).toString());
      c.header('X-RateLimit-Reset', new Date(now + windowMs).toISOString());
    }

    // Cleanup old entries periodically (simple cleanup)
    if (Math.random() < 0.01) {
      // 1% chance to cleanup
      Object.keys(rateLimitStore).forEach((k) => {
        if (rateLimitStore[k].resetAt < now) {
          delete rateLimitStore[k];
        }
      });
    }

    await next();
  };
}

/**
 * Rate limit for AI chat endpoint
 * 10 requests per minute per user
 */
export const chatRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 10,
  keyGenerator: (c) => {
    // Use user ID if authenticated, otherwise IP
    const user = c.get('user');
    return user ? `user:${user.userId}` : `ip:${c.req.header('cf-connecting-ip') || 'unknown'}`;
  },
});

