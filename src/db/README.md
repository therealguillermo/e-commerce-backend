# Database Schema (`src/db`)

This directory contains the database schema definition and related documentation for the Shop Edge multi-tenant e-commerce platform. The schema is defined using Drizzle ORM and targets Cloudflare D1 (SQLite).

## Overview

The database schema provides a complete multi-tenant e-commerce data model with support for:
- Multi-tenant platform architecture
- Site/store management
- Product catalog with categories
- Inventory management
- Order processing and fulfillment
- Payment integration (Stripe)
- Image/media management
- Tax and payment settings

## Files

- **`schema.ts`** - Main schema definition file containing all table definitions, constraints, indexes, and TypeScript types
- **`DB_README.md`** - Legacy documentation (being replaced by this README)

## Database Technology Stack

- **ORM**: Drizzle ORM
- **Database**: Cloudflare D1 (SQLite)
- **Dialect**: SQLite
- **Migration Tool**: Drizzle Kit

## Schema Architecture

The schema is organized into logical layers:

### Layer A — Platform (Multi-Tenant Foundation)

Core platform tables that enable multi-tenancy:

#### `tenants`
- **Purpose**: Root entity for multi-tenancy
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `name` (TEXT, NOT NULL): Tenant name
  - `createdAt` (INTEGER): Unix timestamp
- **Relationships**: Referenced by all other tables via `tenantId`

#### `users`
- **Purpose**: User accounts scoped to tenants
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `email` (TEXT, NOT NULL): User email (lowercase, unique per tenant)
  - `passwordHash` (TEXT, NOT NULL): Bcrypt password hash
  - `role` (TEXT, NOT NULL): `owner` | `admin` | `staff`
  - `createdAt` (INTEGER): Unix timestamp
- **Constraints**:
  - Unique index on `(tenantId, email)`
  - Check constraint: `role IN ('owner','admin','staff')`

### Layer B — Sites (Store Management)

Tables for managing multiple stores/sites per tenant:

#### `sites`
- **Purpose**: Individual storefronts/sites within a tenant
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `slug` (TEXT, NOT NULL): URL-friendly identifier (unique per tenant)
  - `title` (TEXT): Site title
  - `url` (TEXT): Site URL
  - `createdAt` (INTEGER): Unix timestamp
- **Constraints**:
  - Unique index on `(tenantId, slug)`

#### `siteSettings`
- **Purpose**: Configuration and settings for each site
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `siteId` (TEXT, FK → sites.id, CASCADE, UNIQUE): One-to-one with sites
  - `siteTitle` (TEXT): Display title
  - `logoUrl` (TEXT): Deprecated logo URL
  - `logoImageId` (TEXT, FK → images.id, SET NULL): Reference to image table
  - `theme` (TEXT): Theme identifier
  - `config` (TEXT, JSON): Additional configuration object
- **Constraints**:
  - Unique index on `siteId` (one settings per site)

### Layer C — Catalog (E-commerce Data)

Product catalog and category management:

#### `categories`
- **Purpose**: Product categories with hierarchical support
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `siteId` (TEXT, FK → sites.id, CASCADE): Site ownership
  - `slug` (TEXT, NOT NULL): URL-friendly identifier
  - `name` (TEXT, NOT NULL): Display name
  - `parentId` (TEXT, FK → categories.id, NULLABLE): Self-referential for hierarchy
- **Constraints**:
  - Unique index on `(tenantId, siteId, slug)`
  - Foreign key to self for parent categories
- **Note**: Each site automatically gets a "Main" category (slug: "main") when created

#### `products`
- **Purpose**: Product catalog items
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `siteId` (TEXT, FK → sites.id, CASCADE): Site ownership
  - `categoryId` (TEXT, FK → categories.id, RESTRICT, NOT NULL): Required category
  - `slug` (TEXT, NOT NULL): URL-friendly identifier
  - `title` (TEXT, NOT NULL): Product title
  - `description` (TEXT): Product description
  - `status` (TEXT, NOT NULL): `draft` | `active` | `archived`
  - `mainImageId` (TEXT, FK → images.id, SET NULL): Primary product image
  - `priceAmountCents` (INTEGER, NOT NULL): Price in cents (non-negative)
  - `currencyCode` (TEXT, DEFAULT 'USD'): ISO 4217 currency code
  - `sku` (TEXT, NOT NULL): Stock keeping unit (unique per tenant/site)
  - `createdAt` (INTEGER): Unix timestamp
  - `updatedAt` (INTEGER): Unix timestamp (managed by application)
  - `deletedAt` (INTEGER, NULLABLE): Soft delete timestamp
- **Constraints**:
  - Unique index on `(tenantId, siteId, slug)`
  - Unique index on `(tenantId, siteId, sku)`
  - Check: `status IN ('draft','active','archived')`
  - Check: `priceAmountCents >= 0`
  - Check: `currencyCode = 'USD' OR length(currencyCode) = 3`
- **Note**: Prices are stored directly on products (no variants table in active use)

#### `productCategories` (Deprecated)
- **Purpose**: Junction table for product-category many-to-many (deprecated)
- **Fields**:
  - `productId` (TEXT, FK → products.id, CASCADE)
  - `categoryId` (TEXT, FK → categories.id, CASCADE)
- **Note**: Products now use direct `categoryId` foreign key. This table exists for backwards compatibility.

#### `productImages`
- **Purpose**: Association between products and images
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `siteId` (TEXT, FK → sites.id, CASCADE): Site ownership
  - `productId` (TEXT, FK → products.id, CASCADE): Product reference
  - `imageId` (TEXT, FK → images.id, CASCADE): Image reference
  - `alt` (TEXT): Alt text for accessibility
  - `position` (INTEGER, DEFAULT 0): Display order

#### `productVariants`
- **Purpose**: Product variants (currently defined but may not be in active use)
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `siteId` (TEXT, FK → sites.id, CASCADE): Site ownership
  - `productId` (TEXT, FK → products.id, CASCADE): Parent product
  - `sku` (TEXT, NOT NULL): Variant SKU (unique per tenant/site)
  - `priceAmountCents` (INTEGER, NOT NULL): Variant price in cents
  - `currencyCode` (TEXT, DEFAULT 'USD'): Currency code (3 chars)
  - `attributes` (TEXT, JSON): Variant attributes object
- **Constraints**:
  - Unique index on `(tenantId, siteId, sku)`
  - Check: `priceAmountCents >= 0`
  - Check: `length(currencyCode) = 3`

#### `showcases`
- **Purpose**: Image showcases/galleries for sites
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `siteId` (TEXT, FK → sites.id, CASCADE): Site ownership
  - `imageIds` (TEXT, JSON): Array of image UUIDs
  - `createdAt` (INTEGER): Unix timestamp
  - `updatedAt` (INTEGER): Unix timestamp
- **Constraints**:
  - Unique index on `siteId` (one showcase per site)

#### `inventory`
- **Purpose**: Product inventory tracking
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `siteId` (TEXT, FK → sites.id, CASCADE): Site ownership
  - `productId` (TEXT, FK → products.id, CASCADE): Product reference
  - `quantity` (INTEGER, NOT NULL): Available quantity (>= -1, where -1 = unlimited)
  - `safetyStock` (INTEGER, DEFAULT 0): Minimum stock level
- **Constraints**:
  - Unique index on `(tenantId, siteId, productId)`
  - Check: `quantity >= -1` (allows unlimited inventory)
  - Check: `safetyStock >= 0`

### Layer D — Media

#### `images`
- **Purpose**: Image metadata and R2 storage references
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `siteId` (TEXT, FK → sites.id, CASCADE): Site ownership
  - `r2Key` (TEXT, NOT NULL): Cloudflare R2 bucket key
  - `name` (TEXT, NOT NULL): Original filename
  - `contentType` (TEXT, NOT NULL): MIME type
  - `sizeBytes` (INTEGER, NOT NULL): File size in bytes
  - `createdAt` (INTEGER): Unix timestamp
- **Constraints**:
  - Unique index on `(tenantId, siteId, r2Key)`

### Layer E — Orders & Payments

#### `orders`
- **Purpose**: Customer orders
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant ownership
  - `siteId` (TEXT, FK → sites.id, CASCADE): Site ownership
  - `userId` (TEXT, FK → users.id, CASCADE, NULLABLE): User reference (nullable for guest orders)
  - `orderNumber` (TEXT, NOT NULL): Human-readable order number (e.g., "ORD-2024-0001")
  - `status` (TEXT, NOT NULL): `pending` | `processing` | `shipped` | `delivered` | `cancelled` | `refunded`
  - `currencyCode` (TEXT, DEFAULT 'USD'): Currency code
  - `subtotalCents` (INTEGER, NOT NULL): Sum of all items (>= 0)
  - `taxCents` (INTEGER, DEFAULT 0): Tax amount (>= 0)
  - `shippingCents` (INTEGER, DEFAULT 0): Shipping cost (>= 0)
  - `discountCents` (INTEGER, DEFAULT 0): Discount amount (>= 0)
  - `totalCents` (INTEGER, NOT NULL): Final total (>= 0)
  - `customerEmail` (TEXT, NOT NULL): Customer email
  - `customerName` (TEXT, NOT NULL): Customer full name
  - `shippingAddress` (TEXT, JSON): Shipping address object
  - `billingAddress` (TEXT, JSON): Billing address object
  - `notes` (TEXT, NULLABLE): Optional order notes
  - `stripePaymentIntentId` (TEXT, NULLABLE): Stripe PaymentIntent ID
  - `paymentStatus` (TEXT, NULLABLE): `unpaid` | `pending` | `succeeded` | `failed` | `refunded`
  - `stripeFeeCents` (INTEGER, NULLABLE): Stripe processing fee (for accounting)
  - `createdAt` (INTEGER): Unix timestamp
  - `updatedAt` (INTEGER): Unix timestamp (managed by application)
  - `cancelledAt` (INTEGER, NULLABLE): Cancellation timestamp
- **Constraints**:
  - Unique index on `(tenantId, orderNumber)`
  - Check: `status IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')`
  - Check: `paymentStatus IS NULL OR paymentStatus IN ('unpaid', 'pending', 'succeeded', 'failed', 'refunded')`
  - Check: `currencyCode = 'USD' OR length(currencyCode) = 3`
  - Check: All monetary fields >= 0
  - Check: `totalCents = subtotalCents + taxCents + shippingCents - discountCents`

#### `orderItems`
- **Purpose**: Line items within orders (price snapshots)
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `orderId` (TEXT, FK → orders.id, CASCADE): Order reference
  - `productId` (TEXT, FK → products.id, RESTRICT): Product reference (restrict prevents deletion)
  - `quantity` (INTEGER, NOT NULL): Quantity ordered (> 0)
  - `unitPriceCents` (INTEGER, NOT NULL): Price per unit at order time (snapshot, >= 0)
  - `totalPriceCents` (INTEGER, NOT NULL): Total for line item (>= 0)
  - `productTitle` (TEXT, NOT NULL): Product title snapshot at order time
  - `createdAt` (INTEGER): Unix timestamp
- **Constraints**:
  - Check: `quantity > 0`
  - Check: `unitPriceCents >= 0`
  - Check: `totalPriceCents >= 0`
  - Check: `totalPriceCents = quantity * unitPriceCents`
- **Note**: Prices are locked at order creation time to prevent changes to historical orders

#### `processedWebhookEvents`
- **Purpose**: Idempotency tracking for Stripe webhooks
- **Fields**:
  - `eventId` (TEXT, PK): Stripe event ID (e.g., "evt_1234567890")
  - `processedAt` (INTEGER): Unix timestamp when processed

#### `tenantStripeAccounts`
- **Purpose**: Stripe Connect account information per tenant
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant reference
  - `stripeAccountId` (TEXT, NOT NULL): Stripe account ID (unique)
  - `status` (TEXT, NOT NULL): Account status
  - `capabilities` (TEXT, JSON): Account capabilities object
  - `requirementsCurrentlyDue` (TEXT, JSON): Array of requirement strings
  - `requirementsDueBy` (INTEGER, NULLABLE): Unix timestamp
  - `requirementsDisabledReason` (TEXT, NULLABLE): Reason if disabled
  - `lastOnboardingUrl` (TEXT, NULLABLE): Last onboarding URL
  - `lastOnboardingCreatedAt` (INTEGER, NULLABLE): Unix timestamp
  - `financeSnapshot` (TEXT, JSON, NULLABLE): Finance snapshot data
  - `snapshotUpdatedAt` (INTEGER, NULLABLE): Unix timestamp
  - `createdAt` (INTEGER): Unix timestamp
  - `updatedAt` (INTEGER): Unix timestamp
- **Constraints**:
  - Unique index on `stripeAccountId`
  - Unique index on `tenantId` (one Stripe account per tenant)

#### `tenantTaxSettings`
- **Purpose**: Tax calculation settings per tenant
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant reference
  - `enabledStates` (TEXT, JSON): Array of state codes (e.g., ["CA", "NY"])
  - `taxCalculationMethod` (TEXT, DEFAULT 'manual'): `manual` | `stripe_tax`
  - `createdAt` (INTEGER): Unix timestamp
  - `updatedAt` (INTEGER): Unix timestamp
- **Constraints**:
  - Unique index on `tenantId` (one tax settings per tenant)
  - Check: `taxCalculationMethod IN ('manual', 'stripe_tax')`

#### `tenantPaymentSettings`
- **Purpose**: Payment processing settings per tenant
- **Fields**:
  - `id` (TEXT, PK): UUID identifier
  - `tenantId` (TEXT, FK → tenants.id, CASCADE): Tenant reference
  - `stripeFeeHandling` (TEXT, DEFAULT 'tenant_absorbs'): `tenant_absorbs` | `customer_pays`
  - `createdAt` (INTEGER): Unix timestamp
  - `updatedAt` (INTEGER): Unix timestamp
- **Constraints**:
  - Unique index on `tenantId` (one payment settings per tenant)
  - Check: `stripeFeeHandling IN ('tenant_absorbs', 'customer_pays')`

## TypeScript Types

The schema exports several TypeScript types:

- **`TenantStripeAccount`**: Type for `tenantStripeAccounts` table rows
- **`NewTenantStripeAccount`**: Type for inserting into `tenantStripeAccounts`
- **`TenantTaxSettings`**: Type for `tenantTaxSettings` table rows
- **`NewTenantTaxSettings`**: Type for inserting into `tenantTaxSettings`
- **`TenantPaymentSettings`**: Type for `tenantPaymentSettings` table rows
- **`NewTenantPaymentSettings`**: Type for inserting into `tenantPaymentSettings`
- **`StripeBalanceEntry`**: Type for Stripe balance entries
- **`StripePayoutSnapshot`**: Type for Stripe payout snapshots
- **`StripeTransactionSnapshot`**: Type for Stripe transaction snapshots
- **`FinanceSnapshot`**: Type for finance snapshot data

## Database Connection

The database connection is created via `src/lib/database/db.ts`:

```typescript
import { createDb } from '../../lib/database/db';

// In route handlers:
const db = createDb(env);
```

The `createDb` function:
- Takes the Cloudflare Worker `env` object
- Validates that `env.DB` (D1 database binding) exists
- Returns a Drizzle database instance with the schema attached
- Throws descriptive errors if the database binding is missing

## Usage Throughout Codebase

The schema is imported and used across all API routes:

### Direct Schema Imports
Routes import specific tables from the schema:
```typescript
import { products, categories, images } from '../../db/schema';
```

### Common Usage Patterns

1. **Querying with tenant isolation**:
   ```typescript
   const result = await db.select()
     .from(products)
     .where(and(
       eq(products.tenantId, tenantId),
       eq(products.siteId, siteId)
     ));
   ```

2. **Inserting records**:
   ```typescript
   await db.insert(products).values({
     id: crypto.randomUUID(),
     tenantId,
     siteId,
     categoryId,
     slug: 'product-slug',
     title: 'Product Title',
     priceAmountCents: 9999,
     currencyCode: 'USD',
     sku: 'SKU-001',
     status: 'active'
   });
   ```

3. **Updating records**:
   ```typescript
   await db.update(products)
     .set({ title: 'New Title', updatedAt: Math.floor(Date.now() / 1000) })
     .where(eq(products.id, productId));
   ```

4. **Joining tables**:
   ```typescript
   const result = await db.select()
     .from(products)
     .leftJoin(categories, eq(products.categoryId, categories.id))
     .leftJoin(productImages, eq(products.id, productImages.productId));
   ```

## Dependencies

### External Dependencies
- **`drizzle-orm`**: Core ORM library
- **`drizzle-orm/sqlite-core`**: SQLite-specific Drizzle modules
- **`drizzle-kit`**: Migration and schema generation tool

### Internal Dependencies
- **`src/lib/database/db.ts`**: Database connection factory
- Used by all route handlers across:
  - `src/products/`
  - `src/catagories/`
  - `src/orders/`
  - `src/payments/`
  - `src/inventory/`
  - `src/images/`
  - `src/tenants/`
  - `src/auth/`
  - `src/sites/`
  - `src/showcases/`
  - `src/siteBuilder/`

## Configuration

### Drizzle Configuration (`drizzle.config.ts`)

Located at the project root, this file configures:
- **Schema location**: `./src/db/schema.ts`
- **Migration output**: `./drizzle/`
- **Dialect**: `sqlite`
- **Database path**: Automatically detects local vs. remote D1

### Environment Setup

The database requires:
- **Cloudflare D1 binding**: Configured in `wrangler.toml` as `DB`
- **Local development**: Uses `.wrangler/state/v3/d1/` for local SQLite file

## Migrations

### Generating Migrations
```bash
npm run db:generate
```
Generates SQL migration files in `./drizzle/` based on schema changes.

### Applying Migrations
```bash
npm run db:migrate
```
Applies pending migrations to the D1 database.

### Migration Files
Migration files are stored in `./drizzle/` directory:
- Format: `0000_description.sql`, `0001_description.sql`, etc.
- Each migration includes `UP` and `DOWN` SQL statements
- Metadata stored in `./drizzle/meta/`

## Security Model

### Tenant Isolation
- **All tables** include `tenantId` for complete data separation
- **Foreign keys** cascade delete to maintain referential integrity
- **Unique indexes** are scoped to tenant (e.g., `(tenantId, siteId, slug)`)

### Access Control
- **Public Read Access**: Products and categories are publicly readable (no auth required)
- **Authenticated Write**: All create/update/delete operations require JWT authentication
- **Cross-Tenant Protection**: Users can only access/modify their own tenant's data
- **Application-Level Filtering**: All queries must filter by `tenantId` and `siteId`

### Data Integrity
- **Price Locking**: Order prices are snapshots at order creation time
- **Referential Integrity**: Foreign keys prevent orphaned records
- **Check Constraints**: Enforce business rules at database level
- **Soft Deletes**: Products use `deletedAt` for soft deletion

## Design Decisions

### SQLite/D1 Adaptations
- **Timestamps**: Stored as `INTEGER` Unix seconds (not ISO strings)
- **UUIDs**: Stored as `TEXT` (SQLite doesn't have native UUID type)
- **JSON**: Stored as `TEXT` with Drizzle `{ mode: "json" }` for typed access
- **Monetary Values**: Stored as integer cents to avoid floating-point precision issues
- **Case-Insensitive Email**: Application logic normalizes emails to lowercase (D1 lacks `citext`)

### Multi-Tenancy
- **Tenant-First Design**: Every table includes `tenantId` as the primary isolation mechanism
- **Site Scoping**: Most tables also include `siteId` for multi-site support within tenants
- **Cascade Deletes**: Deleting a tenant cascades to all related data

### Price Storage
- **Integer Cents**: All prices stored as `INTEGER` cents (e.g., `9999` = $99.99)
- **Currency Codes**: ISO 4217 format (3 characters, default 'USD')
- **Price Snapshots**: Order items store prices at order time to prevent historical changes

### Inventory
- **Unlimited Inventory**: `quantity = -1` represents unlimited stock
- **Safety Stock**: Separate field for minimum stock level tracking
- **Unique Constraint**: One inventory record per product per site

## Testing

The schema is used in test files:
- **`src/test/setup.ts`**: Sets up test database with migrations
- **`src/test/products.test.ts`**: Tests product operations
- **`src/test/orders.test.ts`**: Tests order operations

Test databases are created fresh for each test run using D1's in-memory capabilities.

## Related Documentation

- **`src/lib/database/db.ts`**: Database connection implementation
- **`drizzle.config.ts`**: Drizzle Kit configuration
- **`scripts/DATABASE_EASY.md`**: Database management scripts documentation
- **`scripts/db.sh`**: Database utility scripts

## Notes

- The `productCategories` junction table exists but is deprecated in favor of direct `categoryId` foreign key
- The `productVariants` table is defined but may not be actively used (products store prices directly)
- Timestamps (`createdAt`, `updatedAt`) are managed by application logic, not database triggers
- The `updatedAt` field must be manually updated in application code when records change

