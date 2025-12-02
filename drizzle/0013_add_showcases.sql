-- Migration: Add showcases table
-- Allows sites to have a showcase with uploaded images (one showcase per site)

CREATE TABLE `showcases` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`site_id` text NOT NULL,
	`image_ids` text DEFAULT '[]' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `showcases_site_unique` ON `showcases` (`site_id`);

-- image_ids should be a JSON array of image UUIDs (e.g., ["uuid1", "uuid2"])
-- Each site can only have one showcase (enforced by unique index on site_id)

