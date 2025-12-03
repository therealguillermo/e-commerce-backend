// src/siteBuilder/services/siteConfig.ts
// Service for managing SiteConfig in the database

import { createDb } from '../../lib/database/db';
import { siteSettings, sites } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { siteConfigSchema, type SiteConfig } from '../schema.zod';
import { minimalStoreTemplate } from '../templates';

/**
 * Get SiteConfig for a given siteId
 * Returns the config from site_settings.config, validated and parsed
 * If missing, returns a default template
 */
export async function getSiteConfig(
  env: any,
  siteId: string,
  tenantId: string
): Promise<SiteConfig> {
  const db = createDb(env);

  // Fetch site_settings for the given siteId and tenantId
  const settings = await db
    .select()
    .from(siteSettings)
    .where(and(eq(siteSettings.siteId, siteId), eq(siteSettings.tenantId, tenantId)))
    .limit(1);

  if (settings.length === 0 || !settings[0]) {
    // No site_settings exists, return default template
    return minimalStoreTemplate();
  }

  const configData = settings[0].config;

  // If config is empty or not an object, return default
  if (!configData || typeof configData !== 'object' || Object.keys(configData).length === 0) {
    return minimalStoreTemplate();
  }

  // Validate and parse the config
  try {
    const validated = siteConfigSchema.parse(configData);
    return validated;
  } catch (error) {
    console.error('Error validating SiteConfig:', error);
    // If validation fails, return default template
    return minimalStoreTemplate();
  }
}

/**
 * Update SiteConfig for a given siteId
 * Validates the config using Zod, then saves to site_settings.config
 * Creates site_settings record if it doesn't exist
 */
export async function updateSiteConfig(
  env: any,
  siteId: string,
  tenantId: string,
  config: unknown
): Promise<SiteConfig> {
  const db = createDb(env);

  // Validate the config
  const validated = siteConfigSchema.parse(config);

  // Check if site_settings exists
  const existing = await db
    .select()
    .from(siteSettings)
    .where(and(eq(siteSettings.siteId, siteId), eq(siteSettings.tenantId, tenantId)))
    .limit(1);

  if (existing.length > 0 && existing[0]) {
    // Update existing site_settings
    await db
      .update(siteSettings)
      .set({
        config: validated as any, // Drizzle will serialize JSON
      })
      .where(eq(siteSettings.id, existing[0].id));
  } else {
    // Create new site_settings record
    await db.insert(siteSettings).values({
      id: crypto.randomUUID(),
      tenantId,
      siteId,
      config: validated as any,
    });
  }

  return validated;
}

/**
 * Check if site belongs to tenant (for authorization)
 */
export async function verifySiteOwnership(
  env: any,
  siteId: string,
  tenantId: string
): Promise<boolean> {
  const db = createDb(env);

  const site = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, siteId), eq(sites.tenantId, tenantId)))
    .limit(1);

  return site.length > 0;
}

