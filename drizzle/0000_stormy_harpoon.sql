CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`title` text NOT NULL,
	`price_cents` integer NOT NULL,
	`image_key` text,
	`published` integer DEFAULT true
);
--> statement-breakpoint
CREATE TABLE `tenants` (
	`id` text PRIMARY KEY NOT NULL,
	`subdomain` text NOT NULL,
	`name` text,
	`plan` text DEFAULT 'free',
	`created_at` integer DEFAULT 1759637219
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tenants_subdomain_unique` ON `tenants` (`subdomain`);