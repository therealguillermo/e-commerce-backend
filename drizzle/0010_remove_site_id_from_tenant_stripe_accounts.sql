-- Migration: make tenant_stripe_accounts tenant-scoped (remove site_id)

PRAGMA foreign_keys=OFF;

CREATE TABLE `tenant_stripe_accounts_new` (
  `id` text PRIMARY KEY NOT NULL,
  `tenant_id` text NOT NULL,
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
  FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE
);

INSERT INTO `tenant_stripe_accounts_new` (
  `id`,
  `tenant_id`,
  `stripe_account_id`,
  `status`,
  `capabilities`,
  `requirements_currently_due`,
  `requirements_due_by`,
  `requirements_disabled_reason`,
  `last_onboarding_url`,
  `last_onboarding_created_at`,
  `finance_snapshot`,
  `snapshot_updated_at`,
  `created_at`,
  `updated_at`
) SELECT
  `id`,
  `tenant_id`,
  `stripe_account_id`,
  `status`,
  `capabilities`,
  `requirements_currently_due`,
  `requirements_due_by`,
  `requirements_disabled_reason`,
  `last_onboarding_url`,
  `last_onboarding_created_at`,
  `finance_snapshot`,
  `snapshot_updated_at`,
  `created_at`,
  `updated_at`
FROM `tenant_stripe_accounts`;

DROP TABLE `tenant_stripe_accounts`;
ALTER TABLE `tenant_stripe_accounts_new` RENAME TO `tenant_stripe_accounts`;

CREATE UNIQUE INDEX `tenant_stripe_accounts_tenant_unique`
  ON `tenant_stripe_accounts` (`tenant_id`);

CREATE UNIQUE INDEX `tenant_stripe_accounts_stripe_account_unique`
  ON `tenant_stripe_accounts` (`stripe_account_id`);

PRAGMA foreign_keys=ON;

