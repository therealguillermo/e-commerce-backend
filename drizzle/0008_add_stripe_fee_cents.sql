-- Migration: Add stripe_fee_cents field to orders table for tracking Stripe processing fees
-- SQLite supports ALTER TABLE ADD COLUMN, so we can add the column directly

-- Add stripe_fee_cents column (nullable, will be populated when payment succeeds)
ALTER TABLE `orders` ADD COLUMN `stripe_fee_cents` integer;

-- Add constraint to ensure fee is non-negative if set
-- Note: SQLite doesn't support adding CHECK constraints via ALTER TABLE,
-- so we'll rely on application-level validation or recreate the table if needed
-- For now, we'll add a comment noting the constraint should be >= 0

-- The constraint is already defined in the schema.ts file:
-- ordersStripeFeeNonnegative: check("orders_stripe_fee_nonnegative", sql`("stripe_fee_cents" IS NULL OR "stripe_fee_cents" >= 0)`)


