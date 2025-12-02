-- Migration: Add tenant tax settings table
-- Allows tenants to configure which states sales tax applies to

CREATE TABLE `tenant_tax_settings` (
  `id` text PRIMARY KEY NOT NULL,
  `tenant_id` text NOT NULL,
  `enabled_states` text NOT NULL DEFAULT '[]',
  `tax_calculation_method` text NOT NULL DEFAULT 'manual',
  `created_at` integer NOT NULL DEFAULT (unixepoch()),
  `updated_at` integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE
);

CREATE UNIQUE INDEX `tenant_tax_settings_tenant_unique`
  ON `tenant_tax_settings` (`tenant_id`);

-- enabled_states should be a JSON array of state codes (e.g., ["CA", "NY", "TX"])
-- tax_calculation_method should be 'manual' or 'stripe_tax'

