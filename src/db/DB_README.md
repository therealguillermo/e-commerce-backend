## Database Schema (Shop Edge Multi-Tenant E-commerce) — v1.0

This project uses Drizzle ORM with Cloudflare D1 (SQLite) for a production-ready multi-tenant e-commerce platform. All UUIDs are stored as `TEXT` and timestamps are stored as Unix seconds (`INTEGER`). JSON columns are stored as `TEXT` with Drizzle `{ mode: "json" }` for typed access.

### **Security Model**
- **Tenant Isolation**: All tables include `tenantId` for complete data separation
- **Public Read Access**: Products and categories are publicly readable (no auth required)
- **Authenticated Write**: All create/update/delete operations require authentication
- **Cross-Tenant Protection**: Users can only access/modify their own tenant's data

### **Layer A — Platform (Multi-Tenant Foundation)**
- **tenants**: `id (uuid, pk)`, `name (text, not null)`, `created_at (unixepoch, default now)`
- **users**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `email (text, not null)`, `password_hash (text, not null)`, `role (owner|admin|staff)`, `created_at (unixepoch, default now)`, `UNIQUE(tenant_id, email)`
- **plans**: `id (text, pk)`, `name (text, not null)`, `max_sites (int, not null)`, `price_monthly_cents (int, not null)`, `features (jsonb, default {})`
- **subscriptions**: `id (uuid, pk)`, `tenant_id (fk tenants.id)`, `plan_id (fk plans.id)`, `status (trial|active|past_due|canceled)`, `current_period_end (unixepoch)`, `created_at (unixepoch, default now)`

**Security**: All platform tables enforce tenant isolation through foreign key constraints and unique indexes.

### **Layer B — Sites (Store Management)**
- **sites**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `slug (text, not null)`, `title (text)`, `url (text)`, `created_at (unixepoch, default now)`, `UNIQUE(tenant_id, slug)`
  - **Auto-Creation**: When a site is created, a default "Main" category (slug: "main", name: "Main") is automatically created for that site. This ensures products always have a default category available.
- **site_settings**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade, unique)`, `site_title (text)`, `logo_url (text)`, `theme (text)`, `config (jsonb, default {})`
- **domains**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `hostname (text, not null)`, `is_primary (boolean, default false)`, `UNIQUE(site_id, hostname)`

**Security**: Sites are tenant-scoped with unique slugs per tenant. Each tenant can have multiple sites.

### **Layer C — Catalog (E-commerce Data)**
- **categories**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `slug (text, not null)`, `name (text, not null)`, `parent_id (uuid, fk categories.id, nullable)`, `UNIQUE(tenant_id, site_id, slug)`
  - **Default Category**: Each site automatically gets a "Main" category (slug: "main") when the site is created. This serves as the default category for products.
- **products**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `category_id (fk categories.id, restrict, not null)`, `slug (text, not null)`, `title (text, not null)`, `description (text)`, `status (draft|active|archived)`, `created_at (unixepoch, default now)`, `updated_at (unixepoch, default now)`, `deleted_at (unixepoch, nullable)`, `UNIQUE(tenant_id, site_id, slug)`
  - **Note**: Each product must have exactly one category. Products default to "Main" category if not specified. The `category_id` is required and enforces referential integrity.
- **product_categories**: `PRIMARY KEY(product_id, category_id)`, `product_id (fk products.id, cascade)`, `category_id (fk categories.id, cascade)`
  - **Note**: This junction table exists for backwards compatibility but is deprecated. Products now use a direct `category_id` foreign key.
- **product_images**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `product_id (fk products.id, cascade)`, `url (text, not null)`, `alt (text)`, `position (int, default 0)`
- **product_variants**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `product_id (fk products.id, cascade)`, `sku (text, not null)`, `price_amount_cents (int, not null)`, `currency_code (char(3) as text, default 'USD')`, `attributes (jsonb, default {})`, `UNIQUE(tenant_id, site_id, sku)`
- **inventory**: `id (uuid, pk)`, `tenant_id (fk tenants.id, cascade)`, `site_id (fk sites.id, cascade)`, `variant_id (fk product_variants.id, cascade)`, `quantity (int, >=0)`, `safety_stock (int, default 0, >=0)`, `UNIQUE(tenant_id, site_id, variant_id)`

**Security**: 
- **Public Read Access**: Products and categories are publicly readable (no authentication required)
- **Authenticated Write**: All create/update/delete operations require authentication and tenant ownership
- **Tenant Isolation**: All catalog data is scoped to tenant and site
- **Cross-Tenant Protection**: Users cannot access other tenants' products or categories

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

### **API Security Implementation**
- **Public Endpoints**: `GET /api/products` and `GET /api/categories` are publicly accessible
- **Protected Endpoints**: All write operations require JWT authentication
- **Tenant Filtering**: All queries automatically filter by authenticated user's `tenantId`
- **Ownership Validation**: Users can only modify data they own
- **Cross-Tenant Protection**: Prevents access to other tenants' data

### **Application-Level Security**
- **Query Filtering**: Always filter by `tenant_id` and `site_id` in application queries
- **Authentication Middleware**: Validates JWT tokens and extracts user context
- **Tenant Isolation**: Enforces data separation at the application level
- **Role-Based Access**: Owner, admin, and staff roles for authorization
- **Automatic Timestamps**: `updated_at` is managed by application logic, not database triggers


