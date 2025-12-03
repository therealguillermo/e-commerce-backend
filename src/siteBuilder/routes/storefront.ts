// src/siteBuilder/routes/storefront.ts
// Public storefront routes for rendering sites

import { OpenAPIHono } from '@hono/zod-openapi';
import { getSiteConfig } from '../services/siteConfig';
import { renderPage } from '../renderer/html';
import { createDb } from '../../lib/database/db';
import { sites } from '../../db/schema';
import { eq } from 'drizzle-orm';

const app = new OpenAPIHono();

// Route: GET /sites/:siteId/*
// Public route - no authentication required
app.get('/sites/:siteId/*', async (c) => {
  try {
    const siteId = c.req.param('siteId');
    const path = c.req.param('*') || '/';

    // Get site to find tenantId
    const db = createDb(c.env);
    const site = await db
      .select()
      .from(sites)
      .where(eq(sites.id, siteId))
      .limit(1);

    if (site.length === 0 || !site[0]) {
      return c.html('<h1>Site not found</h1>', 404);
    }

    const tenantId = site[0].tenantId;

    // Get site config
    const config = await getSiteConfig(c.env, siteId, tenantId);

    // Find page by path
    const page = config.pages.find((p) => p.path === path || (path === '' && p.path === '/'));

    if (!page) {
      return c.html('<h1>Page not found</h1>', 404);
    }

    // Render page with context
    const baseUrl = new URL(c.req.url).origin;
    const html = renderPage(config, page, {
      siteId,
      tenantId,
      baseUrl,
    });

    return c.html(html);
  } catch (error) {
    console.error('Error rendering storefront:', error);
    return c.html('<h1>Internal server error</h1>', 500);
  }
});

// Route: GET /sites/:siteId
// Redirect to home page
app.get('/sites/:siteId', async (c) => {
  const siteId = c.req.param('siteId');
  return c.redirect(`/sites/${siteId}/`);
});

export default app;

