-- Migration: Add processed_webhook_events table for Stripe webhook idempotency
-- This table tracks which Stripe webhook events have been processed to prevent duplicate processing

CREATE TABLE `processed_webhook_events` (
	`event_id` text PRIMARY KEY NOT NULL,
	`processed_at` integer DEFAULT (unixepoch()) NOT NULL
);

-- Index on processed_at for cleanup queries (optional but helpful for maintenance)
-- Note: Not unique since multiple events can be processed at the same timestamp
CREATE INDEX `processed_webhook_events_processed_at_idx` ON `processed_webhook_events` (`processed_at`);

