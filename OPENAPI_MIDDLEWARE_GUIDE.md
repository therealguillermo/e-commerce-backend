# OpenAPIHono Middleware Setup Guide

## The Problem

OpenAPIHono middleware doesn't work the same way as regular Hono middleware. When you use `app.use('*', middleware)`, it doesn't get applied to OpenAPI routes created with `app.openapi()`.

## The Solutions

### Solution 1: Manual Authentication in Route Handlers (Recommended)

This is the most reliable approach for OpenAPIHono:

```typescript
// In your route handler
app.openapi(getProductsRoute, async (c) => {
  try {
    // Manual authentication check
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const token = authHeader.substring(7);
    const { verifyAccessToken } = await import('../../auth/utils/auth');
    const payload = await verifyAccessToken(token);
    
    if (!payload) {
      return c.json({ error: 'Invalid or expired token' }, 401);
    }

    // Your route logic here
    const db = createDb(c.env);
    // ... rest of handler
  } catch (error) {
    console.error('Error:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});
```

### Solution 2: Create a Wrapper Function

Create a helper function to apply authentication:

```typescript
// auth-wrapper.ts
import { Context } from 'hono';
import { verifyAccessToken } from '../auth/utils/auth';

export const withAuth = (handler: (c: Context) => Promise<Response>) => {
  return async (c: Context) => {
    try {
      const authHeader = c.req.header('Authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return c.json({ error: 'Authorization header missing or invalid' }, 401);
      }
      
      const token = authHeader.substring(7);
      const payload = await verifyAccessToken(token);
      
      if (!payload) {
        return c.json({ error: 'Invalid or expired token' }, 401);
      }

      // Set user in context
      c.set('user', payload);
      
      return await handler(c);
    } catch (error) {
      console.error('Authentication error:', error);
      return c.json({ error: 'Authentication failed' }, 401);
    }
  };
};

// Usage in route
app.openapi(getProductsRoute, withAuth(async (c) => {
  // Your route logic here
  const user = c.get('user');
  // ... rest of handler
}));
```

### Solution 3: Use Regular Hono Routes Instead of OpenAPI

If you don't need OpenAPI documentation, use regular Hono routes:

```typescript
// Instead of app.openapi()
app.get('/api/products', authMiddleware, async (c) => {
  // Your route logic
});

app.post('/api/products', authMiddleware, async (c) => {
  // Your route logic
});
```

### Solution 4: Apply Middleware at the Main App Level

Apply middleware before mounting routes:

```typescript
// In main index.ts
const app = new OpenAPIHono();

// Apply middleware to all routes
app.use('*', authMiddleware);

// Then mount your routes
app.route('/api/products', products);
```

## Why OpenAPIHono Middleware Doesn't Work

1. **Route Mounting**: When you use `app.route()`, the middleware from the mounted app doesn't get applied
2. **OpenAPI Specific**: OpenAPI routes are handled differently than regular Hono routes
3. **Framework Limitation**: This is a known limitation of OpenAPIHono

## Best Practices

1. **Use Solution 1** for most cases - it's explicit and reliable
2. **Create helper functions** to avoid code duplication
3. **Test thoroughly** - authentication is critical
4. **Document your approach** - so other developers understand

## Example Implementation

Here's how to implement authentication in all your routes:

```typescript
// auth-helper.ts
export const requireAuth = async (c: Context) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Authorization header missing or invalid');
  }
  
  const token = authHeader.substring(7);
  const { verifyAccessToken } = await import('../auth/utils/auth');
  const payload = await verifyAccessToken(token);
  
  if (!payload) {
    throw new Error('Invalid or expired token');
  }
  
  return payload;
};

// In your route handlers
app.openapi(getProductsRoute, async (c) => {
  try {
    const user = await requireAuth(c);
    c.set('user', user);
    
    // Your route logic here
    const db = createDb(c.env);
    // ... rest of handler
  } catch (error) {
    if (error.message.includes('Authorization') || error.message.includes('Invalid')) {
      return c.json({ error: error.message }, 401);
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});
```

## Testing Your Authentication

```bash
# Test without auth (should fail)
curl "http://localhost:8787/api/products?tenantId=123"

# Test with auth (should work)
curl -H "Authorization: Bearer YOUR_TOKEN" \
  "http://localhost:8787/api/products?tenantId=123"
```

## Summary

The key takeaway is that OpenAPIHono middleware doesn't work as expected with `app.use()`. You need to implement authentication manually in each route handler or use helper functions to avoid code duplication.

