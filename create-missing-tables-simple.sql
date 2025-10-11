-- Create missing tables for authentication system

-- Create users table
CREATE TABLE IF NOT EXISTS `users` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade
);

-- Create unique index for users
CREATE UNIQUE INDEX IF NOT EXISTS `users_tenant_email_unique` ON `users` (`tenant_id`,`email`);

-- Create plans table
CREATE TABLE IF NOT EXISTS `plans` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`max_sites` integer NOT NULL,
	`price_monthly_cents` integer NOT NULL,
	`features` text DEFAULT '{}' NOT NULL
);

-- Create subscriptions table
CREATE TABLE IF NOT EXISTS `subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`status` text NOT NULL,
	`current_period_end` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON UPDATE no action ON DELETE no action
);

-- Create sites table
CREATE TABLE IF NOT EXISTS `sites` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`slug` text NOT NULL,
	`title` text,
	`url` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE UNIQUE INDEX IF NOT EXISTS `sites_tenant_slug_unique` ON `sites` (`tenant_id`,`slug`);

-- Update products table to match new schema
-- Add missing columns if they don't exist
ALTER TABLE `products` ADD COLUMN `site_id` text;
ALTER TABLE `products` ADD COLUMN `slug` text;
ALTER TABLE `products` ADD COLUMN `description` text;
ALTER TABLE `products` ADD COLUMN `status` text DEFAULT 'draft';
ALTER TABLE `products` ADD COLUMN `updated_at` integer;
ALTER TABLE `products` ADD COLUMN `deleted_at` integer;
