import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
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

const app = new Hono();

// Get all categories for a tenant and site
app.get('/', 
  zValidator('query', GetCategoriesQuerySchema),
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId, siteId, limit = 50, offset = 0 } = c.req.valid('query');

      const allCategories = await db.select()
        .from(categories)
        .where(and(
          eq(categories.tenantId, tenantId),
          eq(categories.siteId, siteId)
        ))
        .limit(limit)
        .offset(offset);
      
      return c.json({ categories: allCategories });
    } catch (error) {
      console.error('Error fetching categories:', error);
      return c.json({ error: 'Internal server error' }, 500);
    }
  }
);

// Get a single category
app.get('/:id', async (c) => {
  try {
    const db = createDb(c.env);
    const id = c.req.param('id');
    
    // Validate UUID format
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return c.json({ error: 'Invalid category ID format' }, 400);
    }
    
    const category = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
    
    if (category.length === 0) {
      return c.json({ error: 'Category not found' }, 404);
    }
    
    return c.json({ category: category[0] });
  } catch (error) {
    console.error('Error fetching category:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Create a new category
app.post('/', 
  zValidator('json', CreateCategorySchema),
  async (c) => {
    try {
      const db = createDb(c.env);
      const body = c.req.valid('json');
      
      // Check if slug already exists for this tenant and site
      const existingCategory = await db.select()
        .from(categories)
        .where(and(
          eq(categories.tenantId, body.tenantId),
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
            eq(categories.tenantId, body.tenantId),
            eq(categories.siteId, body.siteId)
          ))
          .limit(1);
        
        if (parentCategory.length === 0) {
          return c.json({ error: 'Parent category not found or does not belong to this tenant/site' }, 400);
        }
      }
      
      const newCategory = {
        id: crypto.randomUUID(),
        tenantId: body.tenantId,
        siteId: body.siteId,
        slug: body.slug,
        name: body.name,
        parentId: body.parentId || null,
      };
      
      await db.insert(categories).values(newCategory);
      
      return c.json({ category: newCategory }, 201);
    } catch (error) {
      console.error('Error creating category:', error);
      return c.json({ error: 'Internal server error' }, 500);
    }
  }
);

// Update a category
app.put('/:id', 
  zValidator('json', UpdateCategorySchema),
  async (c) => {
    try {
      const db = createDb(c.env);
      const id = c.req.param('id');
      const body = c.req.valid('json');
      
      // Validate UUID format
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return c.json({ error: 'Invalid category ID format' }, 400);
      }
      
      // Check if category exists
      const existingCategory = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
      if (existingCategory.length === 0) {
        return c.json({ error: 'Category not found' }, 404);
      }
      
      const currentCategory = existingCategory[0];
      
      // If slug is being updated, check for conflicts
      if (body.slug && body.slug !== currentCategory.slug) {
        const slugConflict = await db.select()
          .from(categories)
          .where(and(
            eq(categories.tenantId, currentCategory.tenantId),
            eq(categories.siteId, currentCategory.siteId),
            eq(categories.slug, body.slug),
            // Exclude current category from conflict check
            // Note: This is a simplified check - in production you'd want to use ne() or similar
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
              eq(categories.tenantId, currentCategory.tenantId),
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
      return c.json({ error: 'Internal server error' }, 500);
    }
  }
);

// Delete a category
app.delete('/:id', async (c) => {
  try {
    const db = createDb(c.env);
    const id = c.req.param('id');
    
    // Validate UUID format
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return c.json({ error: 'Invalid category ID format' }, 400);
    }
    
    // Check if category exists
    const existingCategory = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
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
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Get category hierarchy (categories with their children)
app.get('/hierarchy/:siteId', async (c) => {
  try {
    const db = createDb(c.env);
    const siteId = c.req.param('siteId');
    const tenantId = c.req.query('tenantId');
    
    if (!tenantId) {
      return c.json({ error: 'tenantId query parameter is required' }, 400);
    }
    
    // Validate UUID format
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(siteId)) {
      return c.json({ error: 'Invalid site ID format' }, 400);
    }
    
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) {
      return c.json({ error: 'Invalid tenant ID format' }, 400);
    }
    
    // Get all categories for this site
    const allCategories = await db.select()
      .from(categories)
      .where(and(
        eq(categories.tenantId, tenantId),
        eq(categories.siteId, siteId)
      ));
    
    // Build hierarchy
    const categoryMap = new Map();
    const rootCategories = [];
    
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
