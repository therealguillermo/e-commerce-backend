-- Migration: Remove variants, simplify to products-only
-- This migration updates the schema to remove product variants and store prices directly on products

-- Step 1: Add price fields to products table
ALTER TABLE `products` ADD COLUMN `price_amount_cents` integer;
ALTER TABLE `products` ADD COLUMN `currency_code` text DEFAULT 'USD';
ALTER TABLE `products` ADD COLUMN `sku` text;

-- Populate price fields from variants if they exist (one variant per product)
-- This assumes you want to migrate existing variant prices to products
UPDATE `products` 
SET 
  `price_amount_cents` = (
    SELECT `price_amount_cents` 
    FROM `product_variants` 
    WHERE `product_variants`.`product_id` = `products`.`id` 
    LIMIT 1
  ),
  `currency_code` = COALESCE((
    SELECT `currency_code` 
    FROM `product_variants` 
    WHERE `product_variants`.`product_id` = `products`.`id` 
    LIMIT 1
  ), 'USD'),
  `sku` = (
    SELECT `sku` 
    FROM `product_variants` 
    WHERE `product_variants`.`product_id` = `products`.`id` 
    LIMIT 1
  )
WHERE EXISTS (
  SELECT 1 FROM `product_variants` 
  WHERE `product_variants`.`product_id` = `products`.`id`
);

-- Step 2: Update inventory to reference products instead of variants
-- First, create a new inventory table structure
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
	CONSTRAINT `inventory_quantity_nonnegative` CHECK(`quantity` >= 0),
	CONSTRAINT `inventory_safety_nonnegative` CHECK(`safety_stock` >= 0)
);

-- Migrate inventory data from variants to products
-- Note: This assumes one variant per product. If multiple variants exist, you may need to handle this manually.
INSERT INTO `inventory_new` (`id`, `tenant_id`, `site_id`, `product_id`, `quantity`, `safety_stock`)
SELECT 
	i.id,
	i.tenant_id,
	i.site_id,
	pv.product_id,
	i.quantity,
	i.safety_stock
FROM `inventory` i
JOIN `product_variants` pv ON i.variant_id = pv.id
WHERE NOT EXISTS (
	SELECT 1 FROM `inventory_new` in2 
	WHERE in2.tenant_id = i.tenant_id 
	AND in2.site_id = i.site_id 
	AND in2.product_id = pv.product_id
);

-- Drop old inventory table and rename new one
DROP TABLE `inventory`;
ALTER TABLE `inventory_new` RENAME TO `inventory`;

-- Create unique index for inventory
CREATE UNIQUE INDEX `inventory_tenant_site_product_unique` ON `inventory` (`tenant_id`, `site_id`, `product_id`);

-- Step 3: Update order_items to remove variant_id
CREATE TABLE `order_items_new` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`product_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit_price_cents` integer NOT NULL,
	`total_price_cents` integer NOT NULL,
	`product_title` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT `order_items_quantity_check` CHECK(`quantity` > 0),
	CONSTRAINT `order_items_unit_price_nonnegative` CHECK(`unit_price_cents` >= 0),
	CONSTRAINT `order_items_total_price_nonnegative` CHECK(`total_price_cents` >= 0),
	CONSTRAINT `order_items_total_calculation` CHECK(`total_price_cents` = `quantity` * `unit_price_cents`)
);

-- Migrate order_items data (drop variant_id and variant_attributes)
INSERT INTO `order_items_new` (`id`, `order_id`, `product_id`, `quantity`, `unit_price_cents`, `total_price_cents`, `product_title`, `created_at`)
SELECT 
	`id`,
	`order_id`,
	`product_id`,
	`quantity`,
	`unit_price_cents`,
	`total_price_cents`,
	`product_title`,
	`created_at`
FROM `order_items`;

-- Drop old order_items and rename new one
DROP TABLE `order_items`;
ALTER TABLE `order_items_new` RENAME TO `order_items`;

-- Recreate indexes for order_items
CREATE INDEX `order_items_order_id_idx` ON `order_items`(`order_id`);
CREATE INDEX `order_items_product_id_idx` ON `order_items`(`product_id`);

-- Step 4: Add constraints to products table
-- Note: We'll need to populate price_amount_cents and sku for existing products before adding NOT NULL constraints
-- For now, we'll add the constraints without NOT NULL, then update in a follow-up migration

-- Add unique constraint for SKU
CREATE UNIQUE INDEX `products_tenant_site_sku_unique` ON `products` (`tenant_id`, `site_id`, `sku`) WHERE `sku` IS NOT NULL;

-- Add price constraints
-- Note: These will only apply to new rows. Existing rows with NULL prices will need to be updated separately.

