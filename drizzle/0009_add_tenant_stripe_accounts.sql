-- Migration: Tenant Stripe account storage and finance snapshot cache
-- Each tenant/site pair can be mapped to a Stripe connected account.
-- Finance snapshots cache balance/payout/transaction summaries for quick retrieval.

CREATE TABLE `tenant_stripe_accounts` (
  `id` text PRIMARY KEY NOT NULL,
  `tenant_id` text NOT NULL,
  `site_id` text NOT NULL,
  `stripe_account_id` text NOT NULL,
  `status` text NOT NULL,
  `capabilities` text NOT NULL DEFAULT '{}',
  `requirements_currently_due` text NOT NULL DEFAULT '[]',
  `requirements_due_by` integer,
  `requirements_disabled_reason` text,
  `last_onboarding_url` text,
  `last_onboarding_created_at` integer,
  `finance_snapshot` text,
  `snapshot_updated_at` integer,
  `created_at` integer NOT NULL DEFAULT (unixepoch()),
  `updated_at` integer NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON DELETE CASCADE
);

CREATE UNIQUE INDEX `tenant_stripe_accounts_tenant_site_unique`
  ON `tenant_stripe_accounts` (`tenant_id`, `site_id`);

CREATE UNIQUE INDEX `tenant_stripe_accounts_stripe_account_unique`
  ON `tenant_stripe_accounts` (`stripe_account_id`);

