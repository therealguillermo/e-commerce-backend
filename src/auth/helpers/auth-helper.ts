import type { Context } from 'hono';
import { verifyAccessToken } from '../utils/auth';

export interface AuthUser {
  userId: string;
  tenantId: string;
  email: string;
  role: string;
}

/**
 * Require authentication for a route handler
 * Throws an error if authentication fails
 */
export const requireAuth = async (c: Context): Promise<AuthUser> => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Authorization header missing or invalid');
  }
  
  const token = authHeader.substring(7);
  const payload = await verifyAccessToken(token);
  
  if (!payload) {
    throw new Error('Invalid or expired token');
  }
  
  return payload;
};

/**
 * Wrapper function to apply authentication to route handlers
 */
export const withAuth = (handler: (c: Context) => Promise<Response>) => {
  return async (c: Context) => {
    try {
      const user = await requireAuth(c);
      c.set('user', user);
      return await handler(c);
    } catch (error) {
      if (error instanceof Error) {
        if (error.message.includes('Authorization') || error.message.includes('Invalid')) {
          return c.json({ error: error.message }, 401);
        }
      }
      console.error('Authentication error:', error);
      return c.json({ error: 'Authentication failed' }, 401);
    }
  };
};

/**
 * Check if user has required role
 */
export const requireRole = (allowedRoles: string[]) => {
  return (user: AuthUser) => {
    if (!allowedRoles.includes(user.role)) {
      throw new Error(`Insufficient permissions. Required: ${allowedRoles.join(', ')}, Current: ${user.role}`);
    }
  };
};

/**
 * Check if user can access tenant
 */
export const requireTenantAccess = (tenantId: string) => {
  return (user: AuthUser) => {
    if (user.tenantId !== tenantId) {
      throw new Error('Access denied to this tenant');
    }
  };
};
