import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';

// Create OpenAPI app
export const openApiApp = new OpenAPIHono();

// Health check route with OpenAPI
const healthRoute = createRoute({
  method: 'get',
  path: '/api/health',
  tags: ['Health'],
  summary: 'Health check',
  description: 'Check if the API is running',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            status: z.literal('ok'),
            timestamp: z.string().datetime(),
          }),
        },
      },
      description: 'API is healthy',
    },
  },
});

// Products routes with OpenAPI
const getProductsRoute = createRoute({
  method: 'get',
  path: '/api/products',
  tags: ['Products'],
  summary: 'Get all products',
  description: 'Retrieve all products for a tenant',
  request: {
    query: z.object({
      tenantId: z.string().uuid('Invalid tenant ID format'),
      limit: z.string().regex(/^\d+$/).transform(Number).optional(),
      offset: z.string().regex(/^\d+$/).transform(Number).optional(),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            products: z.array(z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              title: z.string(),
              priceCents: z.number().int(),
              imageKey: z.string().optional(),
              published: z.boolean(),
            })),
          }),
        },
      },
      description: 'List of products',
    },
    400: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Bad request',
    },
  },
});

const getProductRoute = createRoute({
  method: 'get',
  path: '/api/products/{id}',
  tags: ['Products'],
  summary: 'Get single product',
  description: 'Retrieve a single product by ID',
  request: {
    params: z.object({
      id: z.string().uuid('Invalid product ID format'),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            product: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              title: z.string(),
              priceCents: z.number().int(),
              imageKey: z.string().optional(),
              published: z.boolean(),
            }),
          }),
        },
      },
      description: 'Product details',
    },
    404: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Product not found',
    },
  },
});

const createProductRoute = createRoute({
  method: 'post',
  path: '/api/products',
  tags: ['Products'],
  summary: 'Create product',
  description: 'Create a new product',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            tenantId: z.string().uuid('Invalid tenant ID format'),
            title: z.string().min(1, 'Title is required').max(255, 'Title too long'),
            priceCents: z.number().int().min(0, 'Price must be positive'),
            imageKey: z.string().optional(),
            published: z.boolean().default(true),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: z.object({
            product: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              title: z.string(),
              priceCents: z.number().int(),
              imageKey: z.string().optional(),
              published: z.boolean(),
            }),
          }),
        },
      },
      description: 'Product created successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Bad request',
    },
  },
});

// Auth routes
const loginRoute = createRoute({
  method: 'post',
  path: '/api/auth/login',
  tags: ['Authentication'],
  summary: 'User login',
  description: 'Authenticate user and get access tokens',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            email: z.string().email('Invalid email format'),
            password: z.string().min(1, 'Password is required'),
            tenantId: z.string().uuid('Invalid tenant ID format'),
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
            accessToken: z.string(),
            refreshToken: z.string(),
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
  },
});

const refreshTokenRoute = createRoute({
  method: 'post',
  path: '/api/auth/refresh',
  tags: ['Authentication'],
  summary: 'Refresh access token',
  description: 'Get new access token using refresh token',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            refreshToken: z.string().min(1, 'Refresh token is required'),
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
            accessToken: z.string(),
            refreshToken: z.string(),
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
  },
});

const logoutRoute = createRoute({
  method: 'post',
  path: '/api/auth/logout',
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
  },
});

const getMeRoute = createRoute({
  method: 'get',
  path: '/api/auth/me',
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
  },
});

// Tenant routes
const registerTenantRoute = createRoute({
  method: 'post',
  path: '/api/tenants/register',
  tags: ['Tenants'],
  summary: 'Register new tenant',
  description: 'Register a new tenant with owner user',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            tenantName: z.string().min(1, 'Tenant name is required').max(100, 'Tenant name too long'),
            email: z.string().email('Invalid email format'),
            password: z.string().min(8, 'Password must be at least 8 characters')
              .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, 
                     'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: z.object({
            accessToken: z.string(),
            refreshToken: z.string(),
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
  },
});

const getTenantRoute = createRoute({
  method: 'get',
  path: '/api/tenants/{tenantId}',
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
            tenant: z.object({
              id: z.string().uuid(),
              subdomain: z.string(),
              name: z.string(),
              plan: z.string(),
              createdAt: z.number(),
            }),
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
  },
});

const updateTenantRoute = createRoute({
  method: 'put',
  path: '/api/tenants/{tenantId}',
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
          schema: z.object({
            name: z.string().min(1, 'Tenant name is required').max(100, 'Tenant name too long'),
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
            tenant: z.object({
              id: z.string().uuid(),
              subdomain: z.string(),
              name: z.string(),
              plan: z.string(),
              createdAt: z.number(),
            }),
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
  },
});

const getTenantUsersRoute = createRoute({
  method: 'get',
  path: '/api/tenants/{tenantId}/users',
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
  },
});

const createTenantUserRoute = createRoute({
  method: 'post',
  path: '/api/tenants/{tenantId}/users',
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
          schema: z.object({
            email: z.string().email('Invalid email format'),
            password: z.string().min(8, 'Password must be at least 8 characters')
              .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, 
                     'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
            role: z.enum(['admin', 'user']),
          }),
        },
      },
    },
  },
  responses: {
    201: {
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
  },
});

// Categories routes
const getCategoriesRoute = createRoute({
  method: 'get',
  path: '/api/categories',
  tags: ['Categories'],
  summary: 'Get all categories',
  description: 'Retrieve all categories for a tenant and site',
  request: {
    query: z.object({
      tenantId: z.string().uuid('Invalid tenant ID format'),
      siteId: z.string().uuid('Invalid site ID format'),
      limit: z.string().regex(/^\d+$/).transform(Number).optional(),
      offset: z.string().regex(/^\d+$/).transform(Number).optional(),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            categories: z.array(z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              siteId: z.string().uuid(),
              slug: z.string(),
              name: z.string(),
              parentId: z.string().uuid().optional(),
            })),
          }),
        },
      },
      description: 'List of categories',
    },
    400: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Bad request',
    },
  },
});

const getCategoryRoute = createRoute({
  method: 'get',
  path: '/api/categories/{id}',
  tags: ['Categories'],
  summary: 'Get single category',
  description: 'Retrieve a single category by ID',
  request: {
    params: z.object({
      id: z.string().uuid('Invalid category ID format'),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            category: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              siteId: z.string().uuid(),
              slug: z.string(),
              name: z.string(),
              parentId: z.string().uuid().optional(),
            }),
          }),
        },
      },
      description: 'Category details',
    },
    404: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Category not found',
    },
  },
});

const createCategoryRoute = createRoute({
  method: 'post',
  path: '/api/categories',
  tags: ['Categories'],
  summary: 'Create category',
  description: 'Create a new category',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            tenantId: z.string().uuid('Invalid tenant ID format'),
            siteId: z.string().uuid('Invalid site ID format'),
            slug: z.string().min(1, 'Slug is required').max(255, 'Slug too long'),
            name: z.string().min(1, 'Name is required').max(255, 'Name too long'),
            parentId: z.string().uuid('Invalid parent ID format').optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: z.object({
            category: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              siteId: z.string().uuid(),
              slug: z.string(),
              name: z.string(),
              parentId: z.string().uuid().optional(),
            }),
          }),
        },
      },
      description: 'Category created successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Bad request',
    },
    409: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Category slug already exists',
    },
  },
});

const updateCategoryRoute = createRoute({
  method: 'put',
  path: '/api/categories/{id}',
  tags: ['Categories'],
  summary: 'Update category',
  description: 'Update an existing category',
  request: {
    params: z.object({
      id: z.string().uuid('Invalid category ID format'),
    }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            slug: z.string().min(1, 'Slug is required').max(255, 'Slug too long').optional(),
            name: z.string().min(1, 'Name is required').max(255, 'Name too long').optional(),
            parentId: z.string().uuid('Invalid parent ID format').optional(),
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
            category: z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              siteId: z.string().uuid(),
              slug: z.string(),
              name: z.string(),
              parentId: z.string().uuid().optional(),
            }),
          }),
        },
      },
      description: 'Category updated successfully',
    },
    404: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Category not found',
    },
    409: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Category slug already exists',
    },
  },
});

const deleteCategoryRoute = createRoute({
  method: 'delete',
  path: '/api/categories/{id}',
  tags: ['Categories'],
  summary: 'Delete category',
  description: 'Delete a category (cannot delete if it has subcategories)',
  request: {
    params: z.object({
      id: z.string().uuid('Invalid category ID format'),
    }),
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
      description: 'Category deleted successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Cannot delete category with subcategories',
    },
    404: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Category not found',
    },
  },
});

const getCategoryHierarchyRoute = createRoute({
  method: 'get',
  path: '/api/categories/hierarchy/{siteId}',
  tags: ['Categories'],
  summary: 'Get category hierarchy',
  description: 'Get hierarchical structure of categories with parent-child relationships',
  request: {
    params: z.object({
      siteId: z.string().uuid('Invalid site ID format'),
    }),
    query: z.object({
      tenantId: z.string().uuid('Invalid tenant ID format'),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
            categories: z.array(z.object({
              id: z.string().uuid(),
              tenantId: z.string().uuid(),
              siteId: z.string().uuid(),
              slug: z.string(),
              name: z.string(),
              parentId: z.string().uuid().optional(),
              children: z.array(z.any()).optional(),
            })),
          }),
        },
      },
      description: 'Category hierarchy retrieved successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string(),
          }),
        },
      },
      description: 'Bad request',
    },
  },
});

// Register routes
openApiApp.openapi(healthRoute, (c) => {
  return c.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

openApiApp.openapi(getProductsRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ products: [] });
});

openApiApp.openapi(getProductRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    product: { 
      id: 'dummy-id', 
      tenantId: 'dummy-tenant', 
      title: 'Dummy Product', 
      priceCents: 1000, 
      imageKey: 'dummy-image.jpg', 
      published: true 
    } 
  }) as any;
});

openApiApp.openapi(createProductRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    product: { 
      id: 'dummy-id', 
      tenantId: 'dummy-tenant', 
      title: 'Dummy Product', 
      priceCents: 1000, 
      imageKey: 'dummy-image.jpg', 
      published: true 
    } 
  }) as any;
});

// Register auth routes
openApiApp.openapi(loginRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    accessToken: 'dummy-token',
    refreshToken: 'dummy-refresh-token',
    user: { id: 'dummy-id', tenantId: 'dummy-tenant', email: 'dummy@example.com', role: 'user', createdAt: Date.now() },
    tenant: { id: 'dummy-tenant', name: 'Dummy Tenant', createdAt: Date.now() }
  }) as any;
});

openApiApp.openapi(refreshTokenRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    accessToken: 'dummy-token',
    refreshToken: 'dummy-refresh-token',
    user: { id: 'dummy-id', tenantId: 'dummy-tenant', email: 'dummy@example.com', role: 'user', createdAt: Date.now() },
    tenant: { id: 'dummy-tenant', name: 'Dummy Tenant', createdAt: Date.now() }
  }) as any;
});

openApiApp.openapi(logoutRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ message: 'Logged out successfully' }) as any;
});

openApiApp.openapi(getMeRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    user: { id: 'dummy-id', tenantId: 'dummy-tenant', email: 'dummy@example.com', role: 'user', createdAt: Date.now() },
    tenant: { id: 'dummy-tenant', name: 'Dummy Tenant', createdAt: Date.now() }
  }) as any;
});

// Register tenant routes
openApiApp.openapi(registerTenantRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    accessToken: 'dummy-token',
    refreshToken: 'dummy-refresh-token',
    user: { id: 'dummy-id', tenantId: 'dummy-tenant', email: 'dummy@example.com', role: 'owner', createdAt: Date.now() },
    tenant: { id: 'dummy-tenant', name: 'Dummy Tenant', createdAt: Date.now() }
  }) as any;
});

openApiApp.openapi(getTenantRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    tenant: { id: 'dummy-tenant', subdomain: 'dummy-subdomain', name: 'Dummy Tenant', plan: 'free', createdAt: Date.now() }
  }) as any;
});

openApiApp.openapi(updateTenantRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    tenant: { id: 'dummy-tenant', subdomain: 'dummy-subdomain', name: 'Updated Tenant', plan: 'free', createdAt: Date.now() }
  }) as any;
});

openApiApp.openapi(getTenantUsersRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    users: [{ id: 'dummy-id', email: 'dummy@example.com', role: 'user', createdAt: Date.now() }]
  }) as any;
});

openApiApp.openapi(createTenantUserRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    user: { id: 'dummy-id', tenantId: 'dummy-tenant', email: 'dummy@example.com', role: 'user', createdAt: Date.now() }
  }) as any;
});

// Register category routes
openApiApp.openapi(getCategoriesRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    categories: [
      { id: 'dummy-id', tenantId: 'dummy-tenant', siteId: 'dummy-site', slug: 'electronics', name: 'Electronics', parentId: null },
      { id: 'dummy-id-2', tenantId: 'dummy-tenant', siteId: 'dummy-site', slug: 'phones', name: 'Phones', parentId: 'dummy-id' }
    ]
  }) as any;
});

openApiApp.openapi(getCategoryRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    category: { id: 'dummy-id', tenantId: 'dummy-tenant', siteId: 'dummy-site', slug: 'electronics', name: 'Electronics', parentId: null }
  }) as any;
});

openApiApp.openapi(createCategoryRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    category: { id: 'dummy-id', tenantId: 'dummy-tenant', siteId: 'dummy-site', slug: 'electronics', name: 'Electronics', parentId: null }
  }) as any;
});

openApiApp.openapi(updateCategoryRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    category: { id: 'dummy-id', tenantId: 'dummy-tenant', siteId: 'dummy-site', slug: 'electronics', name: 'Electronics', parentId: null }
  }) as any;
});

openApiApp.openapi(deleteCategoryRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ message: 'Category deleted successfully' }) as any;
});

openApiApp.openapi(getCategoryHierarchyRoute, (c) => {
  // This would be implemented with actual route logic
  return c.json({ 
    categories: [
      { 
        id: 'dummy-id', 
        tenantId: 'dummy-tenant', 
        siteId: 'dummy-site', 
        slug: 'electronics', 
        name: 'Electronics', 
        parentId: null,
        children: [
          { id: 'dummy-id-2', tenantId: 'dummy-tenant', siteId: 'dummy-site', slug: 'phones', name: 'Phones', parentId: 'dummy-id', children: [] }
        ]
      }
    ]
  }) as any;
});

// OpenAPI JSON endpoint
openApiApp.doc('/api/doc', {
  openapi: '3.0.0',
  info: {
    version: '1.0.0',
    title: 'Shop Edge API',
    description: 'E-commerce API built with Hono, D1, and Cloudflare Workers',
  },
  servers: [
    {
      url: 'http://localhost:8787',
      description: 'Development server',
    },
  ],
} as any);

// Swagger UI endpoint
openApiApp.get('/api/docs', (c) => {
  return c.html(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Shop Edge API Documentation</title>
        <link rel="stylesheet" type="text/css" href="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui.css" />
      </head>
      <body>
        <div id="swagger-ui"></div>
        <script src="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui-bundle.js"></script>
        <script>
          SwaggerUIBundle({
            url: '/api/doc',
            dom_id: '#swagger-ui',
            presets: [
              SwaggerUIBundle.presets.apis,
              SwaggerUIBundle.presets.standalone
            ]
          });
        </script>
      </body>
    </html>
  `);
});
