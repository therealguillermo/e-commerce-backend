PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_tenants` (
	`id` text PRIMARY KEY NOT NULL,
	`subdomain` text NOT NULL,
	`name` text,
	`plan` text DEFAULT 'free',
	`created_at` integer DEFAULT 1759799745
);
--> statement-breakpoint
INSERT INTO `__new_tenants`("id", "subdomain", "name", "plan", "created_at") SELECT "id", "subdomain", "name", "plan", "created_at" FROM `tenants`;--> statement-breakpoint
DROP TABLE `tenants`;--> statement-breakpoint
ALTER TABLE `__new_tenants` RENAME TO `tenants`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `tenants_subdomain_unique` ON `tenants` (`subdomain`);