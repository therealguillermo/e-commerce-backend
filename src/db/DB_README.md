## Database Schema (Shop-Builder / multi-tenant) — v0.1

This project uses Drizzle ORM with Cloudflare D1 (SQLite). All UUIDs are stored as `TEXT` and timestamps are stored as Unix seconds (`INTEGER`). JSON columns are stored as `TEXT` with Drizzle `{ mode: "json" }` for typed access.

### Layer A — Platform
- **tenants**: `id (uuid, pk)`, `name (text, not null)`, `created_at (timestamptz → INTEGER unixepoch, default now)`
- **users**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `email (text, not null)`, `password_hash (text, not null)`, `role (owner|admin|staff)`, `created_at (unixepoch, default now)`, `UNIQUE(tenant_id, email)`
- **plans**: `id (text, pk)`, `name (text, not null)`, `max_sites (int, not null)`, `price_monthly_cents (int, not null)`, `features (jsonb, default {})`
- **subscriptions**: `id (uuid, pk)`, `tenant_id (fk tenants.id)`, `plan_id (fk plans.id)`, `status (trial|active|past_due|canceled)`, `current_period_end (unixepoch)`, `created_at (unixepoch, default now)`

### Layer B — Sites
- **sites**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `slug (text, not null)`, `title (text)`, `url (text)`, `created_at (unixepoch, default now)`, `UNIQUE(tenant_id, slug)`
- **site_settings**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade, unique)`, `site_title (text)`, `logo_url (text)`, `theme (text)`, `config (jsonb, default {})`
- **domains**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `hostname (text, not null)`, `is_primary (boolean, default false)`, `UNIQUE(site_id, hostname)`

### Layer C — Catalog
- **categories**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `slug (text, not null)`, `name (text, not null)`, `parent_id (uuid, fk categories.id, nullable)`, `UNIQUE(tenant_id, site_id, slug)`
- **products**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `slug (text, not null)`, `title (text, not null)`, `description (text)`, `status (draft|active|archived)`, `created_at (unixepoch, default now)`, `updated_at (unixepoch, default now)`, `deleted_at (unixepoch, nullable)`, `UNIQUE(tenant_id, site_id, slug)`
- **product_categories**: `PRIMARY KEY(product_id, category_id)`, `product_id (fk products.id, cascade)`, `category_id (fk categories.id, cascade)`
- **product_images**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `product_id (fk products.id, cascade)`, `url (text, not null)`, `alt (text)`, `position (int, default 0)`
- **product_variants**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `product_id (fk products.id, cascade)`, `sku (text, not null)`, `price_amount_cents (int, not null)`, `currency_code (char(3) as text, default 'USD')`, `attributes (jsonb, default {})`, `UNIQUE(tenant_id, site_id, sku)`
- **inventory**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `variant_id (fk product_variants.id, cascade)`, `quantity (int, >=0)`, `safety_stock (int, default 0, >=0)`, `UNIQUE(tenant_id, site_id, variant_id)`

### SQLite/D1 Adaptations
- Timestamps use `unixepoch()` in default expressions and are stored as `INTEGER` seconds.
- `jsonb` is represented as `TEXT` with Drizzle `{ mode: "json" }`. Defaults use `{}` (object literal), not a string.
- Monetary values use integer cents (`price_amount_cents`, `price_monthly_cents`) to avoid floating point issues.
- Case-insensitive email: D1 lacks `citext`; normalize emails to lowercase in application logic.
- Self-referencing `categories.parent_id` uses an explicit `foreignKey` in the schema.

### Drizzle Code Location
- Tables and constraints are defined in `src/db/schema.ts`.
- Drizzle configuration lives in `drizzle.config.ts` (dialect: sqlite for D1).

### Migrations & Local Dev
- Generate SQL from schema: `npm run db:generate` → outputs to `./drizzle`
- Apply migrations to local D1: `npm run db:migrate`
- Explore schema/data: `npm run db:studio`

### Notes
- Add application-level guards for tenant scoping in queries (always filter by `tenant_id` and `site_id` where relevant).
- Consider background job or trigger emulation for keeping `updated_at` fresh on `products` edits.


