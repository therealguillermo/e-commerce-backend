import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../../lib/database/db';
import { categories } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { 
  CreateCategorySchema, 
  UpdateCategorySchema, 
  GetCategoriesQuerySchema,
  CategoryResponseSchema,
  CategoriesResponseSchema, 
  ErrorResponseSchema 
} from '../../lib/validation/schemas';
import { authMiddleware, enforceTenantIsolation } from '../../auth/middleware/auth';
import { requireAuth } from '../../auth/helpers/auth-helper';

const app = new OpenAPIHono();

// Note: Authentication middleware is applied per route
// GET routes are public, write operations require authentication

// Route definitions
const getCategoriesRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['Categories'],
  summary: 'Get all categories',
  description: 'Retrieve all categories for a tenant and site',
  request: {
    query: z.object({
      siteId: z.string().uuid('Invalid site ID format'),
      limit: z.coerce.number().int().min(1).max(100).default(50).optional(),
      offset: z.coerce.number().int().min(0).default(0).optional(),
    }),
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: CategoriesResponseSchema,
        },
      },
      description: 'List of categories',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Bad request',
    },
    500: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Internal server error',
    },
  },
});

const getCategoryRoute = createRoute({
  method: 'get',
  path: '/{id}',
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
          schema: CategoryResponseSchema,
        },
      },
      description: 'Category details',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Invalid category ID format',
    },
    404: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Category not found',
    },
    500: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Internal server error',
    },
  },
});

const createCategoryRoute = createRoute({
  method: 'post',
  path: '/',
  tags: ['Categories'],
  summary: 'Create category',
  description: 'Create a new category',
  request: {
    body: {
      content: {
        'application/json': {
          schema: CreateCategorySchema,
        },
      },
    },
  },
  responses: {
    201: {
      content: {
        'application/json': {
          schema: CategoryResponseSchema,
        },
      },
      description: 'Category created successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Bad request',
    },
    409: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Category slug already exists',
    },
    500: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Internal server error',
    },
  },
});

const updateCategoryRoute = createRoute({
  method: 'put',
  path: '/{id}',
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
          schema: UpdateCategorySchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: CategoryResponseSchema,
        },
      },
      description: 'Category updated successfully',
    },
    400: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Bad request',
    },
    404: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Category not found',
    },
    409: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Category slug already exists',
    },
    500: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Internal server error',
    },
  },
});

const deleteCategoryRoute = createRoute({
  method: 'delete',
  path: '/{id}',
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
          schema: ErrorResponseSchema,
        },
      },
      description: 'Cannot delete category with subcategories',
    },
    404: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Category not found',
    },
    500: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Internal server error',
    },
  },
});

const getCategoryHierarchyRoute = createRoute({
  method: 'get',
  path: '/hierarchy/{siteId}',
  tags: ['Categories'],
  summary: 'Get category hierarchy',
  description: 'Get hierarchical structure of categories with parent-child relationships',
  request: {
    params: z.object({
      siteId: z.string().uuid('Invalid site ID format'),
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
          schema: ErrorResponseSchema,
        },
      },
      description: 'Bad request',
    },
    500: {
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
      description: 'Internal server error',
    },
  },
});

// Route implementations
app.openapi(getCategoriesRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { siteId, limit = 50, offset = 0 } = c.req.valid('query');

    // Public access - no authentication required
    const allCategories = await db.select()
      .from(categories)
      .where(eq(categories.siteId, siteId))
      .limit(limit)
      .offset(offset);
    
    return c.json({ categories: allCategories });
  } catch (error) {
    console.error('Error fetching categories:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(getCategoryRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    
    // Public access - no authentication required
    const category = await db.select()
      .from(categories)
      .where(eq(categories.id, id))
      .limit(1);
    
    if (category.length === 0) {
      return c.json({ error: 'Category not found' }, 404);
    }
    
    return c.json({ category: category[0] });
  } catch (error) {
    console.error('Error fetching category:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(createCategoryRoute, async (c) => {
  try {
    // Apply authentication middleware manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    
    const db = createDb(c.env);
    const body = c.req.valid('json');
    const userTenantId = user.tenantId;
    
    // Check if slug already exists for this tenant and site
    const existingCategory = await db.select()
      .from(categories)
      .where(and(
        eq(categories.tenantId, userTenantId),
        eq(categories.siteId, body.siteId),
        eq(categories.slug, body.slug)
      ))
      .limit(1);
    
    if (existingCategory.length > 0) {
      return c.json({ error: 'Category slug already exists for this site' }, 409);
    }
    
    // If parentId is provided, verify it exists and belongs to the same tenant/site
    if (body.parentId) {
      const parentCategory = await db.select()
        .from(categories)
        .where(and(
          eq(categories.id, body.parentId),
          eq(categories.tenantId, userTenantId),
          eq(categories.siteId, body.siteId)
        ))
        .limit(1);
      
      if (parentCategory.length === 0) {
        return c.json({ error: 'Parent category not found or does not belong to this tenant/site' }, 400);
      }
    }
    
    const newCategory = {
      id: crypto.randomUUID(),
      tenantId: userTenantId,
      siteId: body.siteId,
      slug: body.slug,
      name: body.name,
      parentId: body.parentId || null,
    };
    
    await db.insert(categories).values(newCategory);
    
    return c.json({ category: newCategory }, 201);
  } catch (error) {
    console.error('Error creating category:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization') || error.message.includes('Invalid') || error.message.includes('Access denied')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(updateCategoryRoute, async (c) => {
  try {
    // Apply authentication middleware manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const userTenantId = user.tenantId;
    
    // Check if category exists and belongs to user's tenant
    const existingCategory = await db.select()
      .from(categories)
      .where(and(
        eq(categories.id, id),
        eq(categories.tenantId, userTenantId)
      ))
      .limit(1);
    if (existingCategory.length === 0) {
      return c.json({ error: 'Category not found' }, 404);
    }
    
    const currentCategory = existingCategory[0];
    
    // If slug is being updated, check for conflicts
    if (body.slug && body.slug !== currentCategory.slug) {
      const slugConflict = await db.select()
        .from(categories)
        .where(and(
          eq(categories.tenantId, userTenantId),
          eq(categories.siteId, currentCategory.siteId),
          eq(categories.slug, body.slug)
        ))
        .limit(1);
      
      if (slugConflict.length > 0) {
        return c.json({ error: 'Category slug already exists for this site' }, 409);
      }
    }
    
    // If parentId is being updated, verify it exists and belongs to the same tenant/site
    if (body.parentId !== undefined) {
      if (body.parentId) {
        // Check if parent exists and belongs to same tenant/site
        const parentCategory = await db.select()
          .from(categories)
          .where(and(
            eq(categories.id, body.parentId),
            eq(categories.tenantId, userTenantId),
            eq(categories.siteId, currentCategory.siteId)
          ))
          .limit(1);
        
        if (parentCategory.length === 0) {
          return c.json({ error: 'Parent category not found or does not belong to this tenant/site' }, 400);
        }
        
        // Prevent setting self as parent
        if (body.parentId === id) {
          return c.json({ error: 'Category cannot be its own parent' }, 400);
        }
      }
    }
    
    // Update category
    const updateData = {
      ...body,
      parentId: body.parentId || null,
    };
    
    await db.update(categories)
      .set(updateData)
      .where(eq(categories.id, id));
    
    // Return updated category
    const updatedCategory = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
    
    return c.json({ category: updatedCategory[0] });
  } catch (error) {
    console.error('Error updating category:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization') || error.message.includes('Invalid') || error.message.includes('Access denied')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(deleteCategoryRoute, async (c) => {
  try {
    // Apply authentication middleware manually
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header missing or invalid' }, 401);
    }
    
    const user = await requireAuth(c);
    
    const db = createDb(c.env);
    const { id } = c.req.valid('param');
    const userTenantId = user.tenantId;
    
    // Check if category exists and belongs to user's tenant
    const existingCategory = await db.select()
      .from(categories)
      .where(and(
        eq(categories.id, id),
        eq(categories.tenantId, userTenantId)
      ))
      .limit(1);
    if (existingCategory.length === 0) {
      return c.json({ error: 'Category not found' }, 404);
    }
    
    // Check if category has children (subcategories)
    const childCategories = await db.select()
      .from(categories)
      .where(eq(categories.parentId, id))
      .limit(1);
    
    if (childCategories.length > 0) {
      return c.json({ error: 'Cannot delete category with subcategories. Please delete subcategories first.' }, 400);
    }
    
    // Delete category
    await db.delete(categories).where(eq(categories.id, id));
    
    return c.json({ message: 'Category deleted successfully' });
  } catch (error) {
    console.error('Error deleting category:', error);
    if (error instanceof Error) {
      if (error.message.includes('Authorization') || error.message.includes('Invalid') || error.message.includes('Access denied')) {
        return c.json({ error: error.message }, 401);
      }
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(getCategoryHierarchyRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { siteId } = c.req.valid('param');
    const userTenantId = c.get('userTenantId');
    
    // Get all categories for this site
    const allCategories = await db.select()
      .from(categories)
      .where(and(
        eq(categories.tenantId, userTenantId),
        eq(categories.siteId, siteId)
      ));
    
    // Build hierarchy
    const categoryMap = new Map<string, any>();
    const rootCategories: any[] = [];
    
    // First pass: create map of all categories
    allCategories.forEach(category => {
      categoryMap.set(category.id, { ...category, children: [] });
    });
    
    // Second pass: build hierarchy
    allCategories.forEach(category => {
      if (category.parentId) {
        const parent = categoryMap.get(category.parentId);
        if (parent) {
          parent.children.push(categoryMap.get(category.id));
        }
      } else {
        rootCategories.push(categoryMap.get(category.id));
      }
    });
    
    return c.json({ categories: rootCategories });
  } catch (error) {
    console.error('Error fetching category hierarchy:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as categories };