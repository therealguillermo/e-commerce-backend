import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../../lib/database/db';
import { users, tenants } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { 
  LoginSchema,
  RefreshTokenSchema,
  AuthResponseSchema
} from '../../lib/validation/schemas';
import { 
  verifyPassword, 
  hashPassword,
  generateAccessToken, 
  generateRefreshToken,
  verifyRefreshToken,
  verifyAccessToken,
  normalizeEmail,
  checkAuthRateLimit,
  recordAuthAttempt
} from '../utils/auth';
import { authMiddleware } from '../middleware/auth';

const app = new OpenAPIHono();

// Route definitions
const loginRoute = createRoute({
  method: 'post',
  path: '/login',
  tags: ['Authentication'],
  summary: 'User login',
  description: 'Authenticate user and get access tokens',
  request: {
    body: {
      content: {
        'application/json': {
          schema: LoginSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: AuthResponseSchema,
        },
      },
      description: 'Login successful',
    },
    401: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Invalid credentials',
    },
    429: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
            retryAfter: z.number(),
          }),
        },
      },
      description: 'Too many login attempts',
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

const refreshTokenRoute = createRoute({
  method: 'post',
  path: '/refresh',
  tags: ['Authentication'],
  summary: 'Refresh access token',
  description: 'Get new access token using refresh token',
  request: {
    body: {
      content: {
        'application/json': {
          schema: RefreshTokenSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: AuthResponseSchema,
        },
      },
      description: 'Token refreshed successfully',
    },
    401: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Invalid or expired refresh token',
    },
    404: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'User or tenant not found',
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

const logoutRoute = createRoute({
  method: 'post',
  path: '/logout',
  tags: ['Authentication'],
  summary: 'User logout',
  description: 'Logout user (client-side token invalidation)',
  security: [{ Bearer: [] }],
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            message: z.string(),
          }),
        },
      },
      description: 'Logout successful',
    },
    401: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Unauthorized',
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

const getMeRoute = createRoute({
  method: 'get',
  path: '/me',
  tags: ['Authentication'],
  summary: 'Get current user profile',
  description: 'Get current authenticated user information',
  security: [{ Bearer: [] }],
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            user: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              email: z.string().email(),
              role: z.string(),
              createdAt: z.number(),
            }),
            tenant: z.object({
              id: z.string().uuid(),
              name: z.string(),
              createdAt: z.number(),
            }),
          }),
        },
      },
      description: 'User profile retrieved successfully',
    },
    401: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Unauthorized',
    },
    404: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'User or tenant not found',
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

const changePasswordRoute = createRoute({
  method: 'post',
  path: '/change-password',
  tags: ['Authentication'],
  summary: 'Change password',
  description: 'Change user password',
  security: [{ Bearer: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            currentPassword: z.string().min(1, 'Current password is required'),
            newPassword: z.string().min(8, 'Password must be at least 8 characters')
              .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, 
                     'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character')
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
            message: z.string(),
          }),
        },
      },
      description: 'Password changed successfully',
    },
    401: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Current password is incorrect',
    },
    404: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'User not found',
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
app.openapi(loginRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { email, password } = c.req.valid('json');
    
    const normalizedEmail = normalizeEmail(email);
    
    // Rate limiting check
    const rateLimit = checkAuthRateLimit(normalizedEmail);
    
    if (!rateLimit.allowed) {
      return c.json({ 
        error: 'Too many login attempts. Please try again later.',
        retryAfter: 15 * 60 // 15 minutes
      }, 429);
    }
    
    // Find user by email only (across all tenants)
    const user = await db.select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    
    if (user.length === 0) {
      recordAuthAttempt(normalizedEmail, false);
      return c.json({ error: 'Invalid credentials' }, 401);
    }
    
    const foundUser = user[0]!;
    
    // Verify password
    const isValidPassword = await verifyPassword(password, foundUser.passwordHash);
    
    if (!isValidPassword) {
      recordAuthAttempt(normalizedEmail, false);
      return c.json({ error: 'Invalid credentials' }, 401);
    }
    
    // Get tenant information using the user's tenantId
    const tenant = await db.select()
      .from(tenants)
      .where(eq(tenants.id, foundUser.tenantId))
      .limit(1);
    
    if (tenant.length === 0) {
      return c.json({ error: 'Tenant not found' }, 404);
    }
    
    const foundTenant = tenant[0]!;
    
    // Generate tokens
    const tokenPayload = {
      userId: foundUser.id,
      tenantId: foundUser.tenantId,
      email: foundUser.email,
      role: foundUser.role as 'owner' | 'admin' | 'staff'
    };
    
    const accessToken = await generateAccessToken(tokenPayload);
    const refreshToken = await generateRefreshToken(tokenPayload);
    
    // Record successful attempt
    recordAuthAttempt(normalizedEmail, true);
    
    return c.json({
      accessToken,
      refreshToken,
      user: {
        id: foundUser.id,
        tenantId: foundUser.tenantId,
        email: foundUser.email,
        role: foundUser.role,
        createdAt: foundUser.createdAt
      },
      tenant: {
        id: foundTenant.id,
        name: foundTenant.name,
        createdAt: foundTenant.createdAt
      }
    });
    
  } catch (error) {
    console.error('Error during login:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(refreshTokenRoute, async (c) => {
  try {
    const { refreshToken } = c.req.valid('json');
    
    // Verify refresh token
    const payload = await verifyRefreshToken(refreshToken);
    
    if (!payload) {
      return c.json({ error: 'Invalid or expired refresh token' }, 401);
    }
    
    // Get fresh user data
    const db = createDb(c.env);
    const user = await db.select()
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);
    
    if (user.length === 0) {
      return c.json({ error: 'User not found' }, 404);
    }
    
    const foundUser = user[0]!;
    
    // Get tenant information
    const tenant = await db.select()
      .from(tenants)
      .where(eq(tenants.id, payload.tenantId))
      .limit(1);
    
    if (tenant.length === 0) {
      return c.json({ error: 'Tenant not found' }, 404);
    }
    
    const foundTenant = tenant[0]!;
    
    // Generate new tokens
    const tokenPayload = {
      userId: foundUser.id,
      tenantId: foundUser.tenantId,
      email: foundUser.email,
      role: foundUser.role as 'owner' | 'admin' | 'staff'
    };
    
    const newAccessToken = await generateAccessToken(tokenPayload);
    const newRefreshToken = await generateRefreshToken(tokenPayload);
    
    return c.json({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      user: {
        id: foundUser.id,
        tenantId: foundUser.tenantId,
        email: foundUser.email,
        role: foundUser.role,
        createdAt: foundUser.createdAt
      },
      tenant: {
        id: foundTenant.id,
        name: foundTenant.name,
        createdAt: foundTenant.createdAt
      }
    });
    
  } catch (error) {
    console.error('Error refreshing token:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(logoutRoute, async (c) => {
  try {
    // Check authentication manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const token = authHeader.substring(7);
    const payload = await verifyAccessToken(token);
    
    if (!payload) {
      return c.json({ error: 'Invalid or expired token' }, 401);
    }
    
    // In a production system, you might want to maintain a blacklist of tokens
    // For now, we'll just return success - the client should discard the tokens
    return c.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Error during logout:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(getMeRoute, async (c) => {
  try {
    // Check authentication manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const token = authHeader.substring(7);
    const payload = await verifyAccessToken(token);
    
    if (!payload) {
      return c.json({ error: 'Invalid or expired token' }, 401);
    }
    
    const db = createDb(c.env);
    
    // Get fresh user data
    const userData = await db.select()
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);
    
    if (userData.length === 0) {
      return c.json({ error: 'User not found' }, 404);
    }
    
    const foundUser = userData[0]!;
    
    // Get tenant information
    const tenant = await db.select()
      .from(tenants)
      .where(eq(tenants.id, payload.tenantId))
      .limit(1);
    
    if (tenant.length === 0) {
      return c.json({ error: 'Tenant not found' }, 404);
    }
    
    const foundTenant = tenant[0]!;
    
    return c.json({
      user: {
        id: foundUser.id,
        tenantId: foundUser.tenantId,
        email: foundUser.email,
        role: foundUser.role,
        createdAt: foundUser.createdAt
      },
      tenant: {
        id: foundTenant.id,
        name: foundTenant.name,
        createdAt: foundTenant.createdAt
      }
    });
    
  } catch (error) {
    console.error('Error fetching user profile:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(changePasswordRoute, async (c) => {
  try {
    // Check authentication manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const token = authHeader.substring(7);
    const payload = await verifyAccessToken(token);
    
    if (!payload) {
      return c.json({ error: 'Invalid or expired token' }, 401);
    }
    
    const db = createDb(c.env);
    const { currentPassword, newPassword } = c.req.valid('json');
    
    // Get current user data
    const userData = await db.select()
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);
    
    if (userData.length === 0) {
      return c.json({ error: 'User not found' }, 404);
    }
    
    const foundUser = userData[0]!;
    
    // Verify current password
    const isCurrentPasswordValid = await verifyPassword(currentPassword, foundUser.passwordHash);
    
    if (!isCurrentPasswordValid) {
      return c.json({ error: 'Current password is incorrect' }, 401);
    }
    
    // Hash new password
    const newPasswordHash = await hashPassword(newPassword);
    
    // Update password
    await db.update(users)
      .set({ passwordHash: newPasswordHash })
      .where(eq(users.id, payload.userId));
    
    return c.json({ message: 'Password changed successfully' });
    
  } catch (error) {
    console.error('Error changing password:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as auth };