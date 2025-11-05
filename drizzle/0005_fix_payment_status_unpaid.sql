-- Migration: Fix payment_status constraint to include 'unpaid'
-- SQLite doesn't support ALTER TABLE to modify CHECK constraints, so we need to recreate the table

-- Step 1: Create new orders table with updated constraint
CREATE TABLE `orders_new` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`site_id` text NOT NULL,
	`user_id` text,
	`order_number` text NOT NULL,
	`status` text NOT NULL,
	`currency_code` text DEFAULT 'USD' NOT NULL,
	`subtotal_cents` integer NOT NULL,
	`tax_cents` integer DEFAULT 0 NOT NULL,
	`shipping_cents` integer DEFAULT 0 NOT NULL,
	`discount_cents` integer DEFAULT 0 NOT NULL,
	`total_cents` integer NOT NULL,
	`customer_email` text NOT NULL,
	`customer_name` text NOT NULL,
	`shipping_address` text NOT NULL,
	`billing_address` text NOT NULL,
	`notes` text,
	`stripe_payment_intent_id` text,
	`payment_status` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	`cancelled_at` integer,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `orders_status_check` CHECK(`status` IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')),
	CONSTRAINT `orders_payment_status_check` CHECK(`payment_status` IS NULL OR `payment_status` IN ('unpaid', 'pending', 'succeeded', 'failed', 'refunded')),
	CONSTRAINT `orders_currency_code_check` CHECK(`currency_code` = 'USD' OR length(`currency_code`) = 3),
	CONSTRAINT `orders_subtotal_nonnegative` CHECK(`subtotal_cents` >= 0),
	CONSTRAINT `orders_tax_nonnegative` CHECK(`tax_cents` >= 0),
	CONSTRAINT `orders_shipping_nonnegative` CHECK(`shipping_cents` >= 0),
	CONSTRAINT `orders_discount_nonnegative` CHECK(`discount_cents` >= 0),
	CONSTRAINT `orders_total_nonnegative` CHECK(`total_cents` >= 0),
	CONSTRAINT `orders_total_calculation` CHECK(`total_cents` = `subtotal_cents` + `tax_cents` + `shipping_cents` - `discount_cents`)
);

-- Step 2: Copy all data from old table to new table
INSERT INTO `orders_new` SELECT * FROM `orders`;

-- Step 3: Disable foreign keys temporarily to allow dropping the old table
PRAGMA foreign_keys = OFF;

-- Step 4: Drop old orders table
DROP TABLE `orders`;

-- Step 5: Rename new table to orders
ALTER TABLE `orders_new` RENAME TO `orders`;

-- Step 6: Re-enable foreign keys
PRAGMA foreign_keys = ON;

-- Step 7: Recreate indexes
CREATE INDEX `orders_tenant_id_idx` ON `orders`(`tenant_id`);
CREATE INDEX `orders_site_id_idx` ON `orders`(`site_id`);
CREATE INDEX `orders_user_id_idx` ON `orders`(`user_id`) WHERE `user_id` IS NOT NULL;
CREATE INDEX `orders_status_idx` ON `orders`(`status`);
CREATE INDEX `orders_order_number_idx` ON `orders`(`order_number`);
CREATE INDEX `orders_stripe_payment_intent_id_idx` ON `orders`(`stripe_payment_intent_id`) WHERE `stripe_payment_intent_id` IS NOT NULL;
CREATE INDEX `orders_customer_email_idx` ON `orders`(`customer_email`);
CREATE UNIQUE INDEX `orders_tenant_order_number_unique` ON `orders`(`tenant_id`, `order_number`);

