import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../../lib/database/db';
import { tenants, users } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { 
  CreateTenantSchema,
  TenantSchema,
  CreateUserSchema,
  UserSchema,
  RegisterSchema,
  AuthResponseSchema
} from '../../lib/validation/schemas';
import { 
  hashPassword, 
  generateAccessToken, 
  generateRefreshToken,
  normalizeEmail,
  checkAuthRateLimit,
  recordAuthAttempt
} from '../../auth/utils/auth';
import { authMiddleware, requireRole } from '../../auth/middleware/auth';

const app = new OpenAPIHono();

// Route definitions
const registerTenantRoute = createRoute({
  method: 'post',
  path: '/register',
  tags: ['Tenants'],
  summary: 'Register new tenant',
  description: 'Register a new tenant with owner user',
  request: {
    body: {
      content: {
        'application/json': {
          schema: RegisterSchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: AuthResponseSchema,
        },
      },
      description: 'Tenant registered successfully',
    },
    409: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Email already registered',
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
      description: 'Too many registration attempts',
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

const getTenantRoute = createRoute({
  method: 'get',
  path: '/{tenantId}',
  tags: ['Tenants'],
  summary: 'Get tenant information',
  description: 'Get tenant information by ID',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({
      tenantId: z.string().uuid('Invalid tenant ID format'),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            tenant: TenantSchema,
          }),
        },
      },
      description: 'Tenant information retrieved successfully',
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
    404: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Tenant not found',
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

const updateTenantRoute = createRoute({
  method: 'put',
  path: '/{tenantId}',
  tags: ['Tenants'],
  summary: 'Update tenant information',
  description: 'Update tenant information (requires owner role)',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({
      tenantId: z.string().uuid('Invalid tenant ID format'),
    }),
    body: {
      content: {
        'application/json': {
          schema: CreateTenantSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            tenant: TenantSchema,
          }),
        },
      },
      description: 'Tenant updated successfully',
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

const getTenantUsersRoute = createRoute({
  method: 'get',
  path: '/{tenantId}/users',
  tags: ['Tenants'],
  summary: 'Get tenant users',
  description: 'Get all users for a tenant (requires admin or owner role)',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({
      tenantId: z.string().uuid('Invalid tenant ID format'),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            users: z.array(z.object({
              id: z.string().uuid(),
              email: z.string().email(),
              role: z.string(),
              createdAt: z.number(),
            })),
          }),
        },
      },
      description: 'Tenant users retrieved successfully',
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

const createTenantUserRoute = createRoute({
  method: 'post',
  path: '/{tenantId}/users',
  tags: ['Tenants'],
  summary: 'Create tenant user',
  description: 'Create a new user in a tenant (requires admin or owner role)',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({
      tenantId: z.string().uuid('Invalid tenant ID format'),
    }),
    body: {
      content: {
        'application/json': {
          schema: CreateUserSchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: z.object({
            user: UserSchema,
          }),
        },
      },
      description: 'User created successfully',
    },
    409: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Email already exists in this tenant',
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

// Route implementations
app.openapi(registerTenantRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { tenantName, email, password } = c.req.valid('json');
    
    // Rate limiting check
    const normalizedEmail = normalizeEmail(email);
    const rateLimit = checkAuthRateLimit(normalizedEmail);
    
    if (!rateLimit.allowed) {
      return c.json({ 
        error: 'Too many registration attempts. Please try again later.',
        retryAfter: 15 * 60 // 15 minutes
      }, 429);
    }
    
    // Check if email already exists across all tenants
    const existingUser = await db.select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    
    if (existingUser.length > 0) {
      recordAuthAttempt(normalizedEmail, false);
      return c.json({ error: 'Email already registered' }, 409);
    }
    
    // Create tenant
    const tenantId = crypto.randomUUID();
    const subdomain = tenantName.toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + tenantId.substring(0, 8);
    const newTenant = {
      id: tenantId,
      subdomain: subdomain,
      name: tenantName,
      plan: 'free',
      createdAt: Math.floor(Date.now() / 1000)
    };
    
    await db.insert(tenants).values(newTenant);
    
    // Create owner user
    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(password);
    
    const newUser = {
      id: userId,
      tenantId: tenantId,
      email: normalizedEmail,
      passwordHash: passwordHash,
      role: 'owner' as const,
      createdAt: Math.floor(Date.now() / 1000)
    };
    
    await db.insert(users).values(newUser);
    
    // Generate tokens
    const tokenPayload = {
      userId: userId,
      tenantId: tenantId,
      email: normalizedEmail,
      role: 'owner' as const
    };
    
    const accessToken = await generateAccessToken(tokenPayload);
    const refreshToken = await generateRefreshToken(tokenPayload);
    
    // Record successful attempt
    recordAuthAttempt(normalizedEmail, true);
    
    return c.json({
      accessToken,
      refreshToken,
      user: {
        id: userId,
        tenantId: tenantId,
        email: normalizedEmail,
        role: 'owner',
        createdAt: newUser.createdAt
      },
      tenant: {
        id: tenantId,
        name: tenantName,
        createdAt: newTenant.createdAt
      }
    }, 201);
    
  } catch (error) {
    console.error('Error registering tenant:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(getTenantRoute, 
  authMiddleware,
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId } = c.req.valid('param');
      const user = c.get('user');
      
      // Ensure user can only access their own tenant
      if (user.tenantId !== tenantId) {
        return c.json({ error: 'Access denied' }, 403);
      }
      
      const tenant = await db.select()
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1);
      
      if (tenant.length === 0) {
        return c.json({ error: 'Tenant not found' }, 404);
      }
      
      return c.json({ tenant: tenant[0] });
    } catch (error) {
      console.error('Error fetching tenant:', error);
      return c.json({ error: 'Internal server error' }, 500);
    }
  }
);

app.openapi(updateTenantRoute,
  authMiddleware,
  requireRole(['owner']),
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId } = c.req.valid('param');
      const { name } = c.req.valid('json');
      const user = c.get('user');
      
      // Ensure user can only update their own tenant
      if (user.tenantId !== tenantId) {
        return c.json({ error: 'Access denied' }, 403);
      }
      
      // Update tenant
      await db.update(tenants)
        .set({ name })
        .where(eq(tenants.id, tenantId));
      
      // Return updated tenant
      const updatedTenant = await db.select()
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1);
      
      return c.json({ tenant: updatedTenant[0] });
    } catch (error) {
      console.error('Error updating tenant:', error);
      return c.json({ error: 'Internal server error' }, 500);
    }
  }
);

app.openapi(getTenantUsersRoute,
  authMiddleware,
  requireRole(['owner', 'admin']),
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId } = c.req.valid('param');
      const user = c.get('user');
      
      // Ensure user can only access their own tenant
      if (user.tenantId !== tenantId) {
        return c.json({ error: 'Access denied' }, 403);
      }
      
      const tenantUsers = await db.select({
        id: users.id,
        email: users.email,
        role: users.role,
        createdAt: users.createdAt
      })
      .from(users)
      .where(eq(users.tenantId, tenantId));
      
      return c.json({ users: tenantUsers });
    } catch (error) {
      console.error('Error fetching tenant users:', error);
      return c.json({ error: 'Internal server error' }, 500);
    }
  }
);

app.openapi(createTenantUserRoute,
  authMiddleware,
  requireRole(['owner', 'admin']),
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId } = c.req.valid('param');
      const { email, password, role } = c.req.valid('json');
      const user = c.get('user');
      
      // Ensure user can only create users in their own tenant
      if (user.tenantId !== tenantId) {
        return c.json({ error: 'Access denied' }, 403);
      }
      
      // Check if email already exists in this tenant
      const normalizedEmail = normalizeEmail(email);
      const existingUser = await db.select()
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.email, normalizedEmail)))
        .limit(1);
      
      if (existingUser.length > 0) {
        return c.json({ error: 'Email already exists in this tenant' }, 409);
      }
      
      // Create new user
      const userId = crypto.randomUUID();
      const passwordHash = await hashPassword(password);
      
      const newUser = {
        id: userId,
        tenantId: tenantId,
        email: normalizedEmail,
        passwordHash: passwordHash,
        role: role,
        createdAt: Math.floor(Date.now() / 1000)
      };
      
      await db.insert(users).values(newUser);
      
      return c.json({
        user: {
          id: userId,
          tenantId: tenantId,
          email: normalizedEmail,
          role: role,
          createdAt: newUser.createdAt
        }
      }, 201);
      
    } catch (error) {
      console.error('Error creating user:', error);
      return c.json({ error: 'Internal server error' }, 500);
    }
  }
);

export { app as tenants };