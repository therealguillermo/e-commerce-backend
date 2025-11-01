-- Add category_id column to products table
-- Note: We add it as nullable first to handle existing products, then populate it
ALTER TABLE `products` ADD COLUMN `category_id` text;

-- Update all existing products to use the "Main" category for their site
-- This assumes Main categories already exist (created when sites were created)
-- If a product's site doesn't have a Main category, the application will handle creating it
UPDATE `products` 
SET `category_id` = (
  SELECT c.id 
  FROM `categories` c 
  WHERE c.site_id = `products`.site_id 
    AND c.slug = 'main' 
    AND c.tenant_id = `products`.tenant_id
  LIMIT 1
)
WHERE `category_id` IS NULL;

-- Note: SQLite doesn't support ALTER COLUMN to change nullability directly.
-- The application will enforce NOT NULL constraint through validation.
-- The foreign key constraint will be added via Drizzle schema definition.
-- Any products without a category_id after this migration will need to be handled
-- by the application logic which will auto-create Main category if needed.

