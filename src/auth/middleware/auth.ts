import type { Context, Next } from 'hono';
import { verifyAccessToken } from '../utils/auth';
import type { JWTPayload } from '../../lib/validation/schemas';

// Extend Hono's context to include user information
declare module 'hono' {
  interface ContextVariableMap {
    user: JWTPayload;
    userTenantId: string;
  }
}

// Authentication middleware
export const authMiddleware = async (c: Context, next: Next): Promise<Response | void> => {
  try {
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    const payload = await verifyAccessToken(token);
    
    if (!payload) {
      return c.json({ error: 'Invalid or expired token' }, 401);
    }
    
    // Add user information to context
    c.set('user', payload);
    
    await next();
  } catch (error) {
    console.error('Authentication middleware error:', error);
    return c.json({ error: 'Authentication failed' }, 401);
  }
};

// Role-based authorization middleware
export const requireRole = (allowedRoles: string[]) => {
  return async (c: Context, next: Next): Promise<Response | void> => {
    const user = c.get('user');
    
    if (!user) {
      return c.json({ error: 'Authentication required' }, 401);
    }
    
    if (!allowedRoles.includes(user.role)) {
      return c.json({ 
        error: 'Insufficient permissions',
        required: allowedRoles,
        current: user.role
      }, 403);
    }
    
    await next();
  };
};

// Tenant isolation middleware
export const requireTenantAccess = async (c: Context, next: Next): Promise<Response | void> => {
  const user = c.get('user');
  
  if (!user) {
    return c.json({ error: 'Authentication required' }, 401);
  }
  
  // Check if user is trying to access their own tenant's resources
  const requestedTenantId = c.req.param('tenantId') || c.req.query('tenantId');
  
  if (requestedTenantId && requestedTenantId !== user.tenantId) {
    return c.json({ error: 'Access denied to this tenant' }, 403);
  }
  
  await next();
};

// Enhanced tenant ownership validation for data access
export const validateTenantOwnership = async (c: Context, next: Next): Promise<Response | void> => {
  const user = c.get('user');
  
  if (!user) {
    return c.json({ error: 'Authentication required' }, 401);
  }
  
  // For routes that accept tenantId in body, validate it matches user's tenant
  if (c.req.method === 'POST' || c.req.method === 'PUT' || c.req.method === 'PATCH') {
    try {
      const body = await c.req.json();
      if (body.tenantId && body.tenantId !== user.tenantId) {
        return c.json({ error: 'Cannot create or modify resources for other tenants' }, 403);
      }
    } catch (error) {
      // If JSON parsing fails, continue - validation will happen in route handler
    }
  }
  
  await next();
};

// Middleware to ensure user can only access their own tenant's data
export const enforceTenantIsolation = async (c: Context, next: Next): Promise<Response | void> => {
  const user = c.get('user');
  
  if (!user) {
    return c.json({ error: 'Authentication required' }, 401);
  }
  
  // Set the user's tenantId in context for route handlers to use
  c.set('userTenantId', user.tenantId);
  
  await next();
};

// Optional authentication middleware (doesn't fail if no token)
export const optionalAuth = async (c: Context, next: Next) => {
  try {
    const authHeader = c.req.header('Authorization');
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const payload = await verifyAccessToken(token);
      
      if (payload) {
        c.set('user', payload);
      }
    }
    
    await next();
  } catch (error) {
    // Continue without authentication for optional auth
    await next();
  }
};

// Rate limiting middleware for authentication endpoints
export const authRateLimit = async (c: Context, next: Next) => {
  const clientIP = c.req.header('CF-Connecting-IP') || 
                   c.req.header('X-Forwarded-For') || 
                   c.req.header('X-Real-IP') || 
                   'unknown';
  
  // You can implement more sophisticated rate limiting here
  // For now, we'll rely on the auth utilities
  await next();
};
