-- Add main_image_id to products table
ALTER TABLE `products` ADD COLUMN `main_image_id` text;

-- Add logo_image_id to site_settings table  
ALTER TABLE `site_settings` ADD COLUMN `logo_image_id` text;

-- Rename url column to image_id in product_images table
ALTER TABLE `product_images` RENAME COLUMN `url` TO `image_id`;
