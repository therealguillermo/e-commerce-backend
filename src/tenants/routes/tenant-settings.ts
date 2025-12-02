import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { createDb } from '../../lib/database/db';
import { tenantTaxSettings, tenantPaymentSettings } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { authMiddleware } from '../../auth/middleware/auth';
import {
  TenantParamsSchema,
  ErrorResponseSchema,
  TenantTaxSettingsResponseSchema,
  UpdateTenantTaxSettingsSchema,
  TenantPaymentSettingsResponseSchema,
  UpdateTenantPaymentSettingsSchema,
} from '../../lib/validation/schemas';

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('*', authMiddleware);

// Tax Settings Routes
const getTaxSettingsRoute = createRoute({
  method: 'get',
  path: '/tenants/{tenantId}/tax-settings',
  tags: ['Tenant Settings'],
  summary: 'Get tenant tax settings',
  description: 'Returns the tax settings for a tenant, including enabled states and calculation method.',
  security: [{ Bearer: [] }],
  request: {
    params: TenantParamsSchema,
  },
  responses: {
    200: {
      description: 'Tax settings retrieved successfully',
      content: {
        'application/json': {
          schema: TenantTaxSettingsResponseSchema,
        },
      },
    },
    404: {
      description: 'Tax settings not found',
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

const updateTaxSettingsRoute = createRoute({
  method: 'put',
  path: '/tenants/{tenantId}/tax-settings',
  tags: ['Tenant Settings'],
  summary: 'Update tenant tax settings',
  description: 'Updates the tax settings for a tenant. Creates settings if they do not exist.',
  security: [{ Bearer: [] }],
  request: {
    params: TenantParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: UpdateTenantTaxSettingsSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Tax settings updated successfully',
      content: {
        'application/json': {
          schema: TenantTaxSettingsResponseSchema,
        },
      },
    },
    403: {
      description: 'Forbidden',
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

// Payment Settings Routes
const getPaymentSettingsRoute = createRoute({
  method: 'get',
  path: '/tenants/{tenantId}/payment-settings',
  tags: ['Tenant Settings'],
  summary: 'Get tenant payment settings',
  description: 'Returns the payment settings for a tenant, including Stripe fee handling preference.',
  security: [{ Bearer: [] }],
  request: {
    params: TenantParamsSchema,
  },
  responses: {
    200: {
      description: 'Payment settings retrieved successfully',
      content: {
        'application/json': {
          schema: TenantPaymentSettingsResponseSchema,
        },
      },
    },
    404: {
      description: 'Payment settings not found',
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

const updatePaymentSettingsRoute = createRoute({
  method: 'put',
  path: '/tenants/{tenantId}/payment-settings',
  tags: ['Tenant Settings'],
  summary: 'Update tenant payment settings',
  description: 'Updates the payment settings for a tenant. Creates settings if they do not exist.',
  security: [{ Bearer: [] }],
  request: {
    params: TenantParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: UpdateTenantPaymentSettingsSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Payment settings updated successfully',
      content: {
        'application/json': {
          schema: TenantPaymentSettingsResponseSchema,
        },
      },
    },
    403: {
      description: 'Forbidden',
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

// Tax Settings Handlers
app.openapi(getTaxSettingsRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { tenantId } = c.req.valid('param');
    const user = c.get('user');

    // Ensure user can only access their own tenant
    if (user.tenantId !== tenantId) {
      return c.json({ error: 'Access denied' }, 403);
    }

    // Only owners and admins can view settings
    if (!['owner', 'admin'].includes(user.role)) {
      return c.json({ error: 'Insufficient permissions' }, 403);
    }

    const settings = await db
      .select()
      .from(tenantTaxSettings)
      .where(eq(tenantTaxSettings.tenantId, tenantId))
      .limit(1);

    if (settings.length === 0 || !settings[0]) {
      return c.json({ error: 'Tax settings not found' }, 404);
    }

    return c.json({ settings: settings[0] });
  } catch (error) {
    console.error('Error fetching tax settings:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(updateTaxSettingsRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { tenantId } = c.req.valid('param');
    const body = c.req.valid('json');
    const user = c.get('user');

    // Ensure user can only access their own tenant
    if (user.tenantId !== tenantId) {
      return c.json({ error: 'Access denied' }, 403);
    }

    // Only owners and admins can update settings
    if (!['owner', 'admin'].includes(user.role)) {
      return c.json({ error: 'Insufficient permissions' }, 403);
    }

    const existing = await db
      .select()
      .from(tenantTaxSettings)
      .where(eq(tenantTaxSettings.tenantId, tenantId))
      .limit(1);

    const now = Math.floor(Date.now() / 1000);

    if (existing.length > 0 && existing[0]) {
      // Update existing settings
      const updated = await db
        .update(tenantTaxSettings)
        .set({
          enabledStates: body.enabledStates ?? existing[0].enabledStates,
          taxCalculationMethod: body.taxCalculationMethod ?? existing[0].taxCalculationMethod,
          updatedAt: now,
        })
        .where(eq(tenantTaxSettings.id, existing[0].id))
        .returning();

      return c.json({ settings: updated[0] });
    } else {
      // Create new settings
      // Default to Stripe Tax if Stripe is configured (preferred method)
      // Only use manual if Stripe is not available
      const defaultTaxMethod = c.env?.STRIPE_SECRET_KEY ? 'stripe_tax' : 'manual';
      
      const newSettings = {
        id: crypto.randomUUID(),
        tenantId,
        enabledStates: body.enabledStates ?? [],
        taxCalculationMethod: body.taxCalculationMethod ?? defaultTaxMethod,
        createdAt: now,
        updatedAt: now,
      };

      const created = await db
        .insert(tenantTaxSettings)
        .values(newSettings)
        .returning();

      return c.json({ settings: created[0] });
    }
  } catch (error) {
    console.error('Error updating tax settings:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Payment Settings Handlers
app.openapi(getPaymentSettingsRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { tenantId } = c.req.valid('param');
    const user = c.get('user');

    // Ensure user can only access their own tenant
    if (user.tenantId !== tenantId) {
      return c.json({ error: 'Access denied' }, 403);
    }

    // Only owners and admins can view settings
    if (!['owner', 'admin'].includes(user.role)) {
      return c.json({ error: 'Insufficient permissions' }, 403);
    }

    const settings = await db
      .select()
      .from(tenantPaymentSettings)
      .where(eq(tenantPaymentSettings.tenantId, tenantId))
      .limit(1);

    if (settings.length === 0 || !settings[0]) {
      return c.json({ error: 'Payment settings not found' }, 404);
    }

    return c.json({ settings: settings[0] });
  } catch (error) {
    console.error('Error fetching payment settings:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

app.openapi(updatePaymentSettingsRoute, async (c) => {
  try {
    const db = createDb(c.env);
    const { tenantId } = c.req.valid('param');
    const body = c.req.valid('json');
    const user = c.get('user');

    // Ensure user can only access their own tenant
    if (user.tenantId !== tenantId) {
      return c.json({ error: 'Access denied' }, 403);
    }

    // Only owners and admins can update settings
    if (!['owner', 'admin'].includes(user.role)) {
      return c.json({ error: 'Insufficient permissions' }, 403);
    }

    const existing = await db
      .select()
      .from(tenantPaymentSettings)
      .where(eq(tenantPaymentSettings.tenantId, tenantId))
      .limit(1);

    const now = Math.floor(Date.now() / 1000);

    if (existing.length > 0 && existing[0]) {
      // Update existing settings
      const updated = await db
        .update(tenantPaymentSettings)
        .set({
          stripeFeeHandling: body.stripeFeeHandling,
          updatedAt: now,
        })
        .where(eq(tenantPaymentSettings.id, existing[0].id))
        .returning();

      return c.json({ settings: updated[0] });
    } else {
      // Create new settings
      const newSettings = {
        id: crypto.randomUUID(),
        tenantId,
        stripeFeeHandling: body.stripeFeeHandling,
        createdAt: now,
        updatedAt: now,
      };

      const created = await db
        .insert(tenantPaymentSettings)
        .values(newSettings)
        .returning();

      return c.json({ settings: created[0] });
    }
  } catch (error) {
    console.error('Error updating payment settings:', error);
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export { app as tenantSettings };

