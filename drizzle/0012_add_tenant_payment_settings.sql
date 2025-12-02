-- Migration: Add tenant payment settings table
-- Allows tenants to configure whether customers pay Stripe fees or tenant absorbs them

CREATE TABLE `tenant_payment_settings` (
  `id` text PRIMARY KEY NOT NULL,
  `tenant_id` text NOT NULL,
  `stripe_fee_handling` text NOT NULL DEFAULT 'tenant_absorbs',
  `created_at` integer NOT NULL DEFAULT (unixepoch()),
  `updated_at` integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE
);

CREATE UNIQUE INDEX `tenant_payment_settings_tenant_unique`
  ON `tenant_payment_settings` (`tenant_id`);

-- stripe_fee_handling should be 'tenant_absorbs' or 'customer_pays'
-- Default is 'tenant_absorbs' to maintain current behavior

