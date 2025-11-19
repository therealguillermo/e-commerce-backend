-- Migration: Allow unlimited inventory (-1) in inventory table
-- SQLite doesn't support ALTER TABLE to modify CHECK constraints, so we need to recreate the table

-- Step 1: Create new inventory table with updated constraint
CREATE TABLE `inventory_new` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`site_id` text NOT NULL,
	`product_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`safety_stock` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT `inventory_quantity_nonnegative` CHECK(`quantity` >= -1),
	CONSTRAINT `inventory_safety_nonnegative` CHECK(`safety_stock` >= 0)
);

-- Step 2: Copy all existing data
INSERT INTO `inventory_new` (`id`, `tenant_id`, `site_id`, `product_id`, `quantity`, `safety_stock`)
SELECT `id`, `tenant_id`, `site_id`, `product_id`, `quantity`, `safety_stock`
FROM `inventory`;

-- Step 3: Drop old table and rename new one
DROP TABLE `inventory`;
ALTER TABLE `inventory_new` RENAME TO `inventory`;

-- Step 4: Recreate unique index
CREATE UNIQUE INDEX `inventory_tenant_site_product_unique` ON `inventory` (`tenant_id`, `site_id`, `product_id`);

