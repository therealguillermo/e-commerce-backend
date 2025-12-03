# lib - Shared Library Utilities

The `lib` directory contains shared utility modules used across the application. These are foundational libraries that provide database access, validation schemas, and image management functionality.

## Directory Structure

```
lib/
├── database/     # Database connection and ORM utilities
├── images/       # Image cleanup and reference management
└── validation/   # Zod validation schemas for API requests/responses
```

---

## database/

### Overview
Provides database connection utilities using Drizzle ORM with Cloudflare D1 bindings.

### Files

#### `db.ts`
Creates and configures a Drizzle ORM database instance connected to Cloudflare D1.

**Exports:**
- `createDb(env: any): Database` - Creates a Drizzle database instance
- `Database` - Type alias for the database instance

**Function Details:**

##### `createDb(env: any)`
Creates a Drizzle ORM database instance from the Cloudflare environment's D1 binding.

**Parameters:**
- `env` - Cloudflare environment object containing the `DB` binding

**Returns:**
- `Database` - Configured Drizzle database instance with schema

**Throws:**
- `Error` - If `env.DB` is not available, with diagnostic information about available environment keys

**Usage:**
```typescript
import { createDb } from './lib/database/db';

const db = createDb(env);
```

**Dependencies:**
- `drizzle-orm/d1` - Drizzle ORM D1 adapter
- `../../db/schema` - Database schema definitions

**Environment Requirements:**
- `env.DB` - Cloudflare D1 database binding (must be configured in `wrangler.toml`)

**Error Handling:**
Provides detailed error messages when the database binding is missing, including:
- Available environment keys
- Instructions for local development (`--persist-to=.wrangler/state`)
- Migration application reminders

#### `index.ts`
Re-exports all database utilities.

**Exports:**
- All exports from `./db`

---

## images/

### Overview
Provides utilities for managing image references and cleanup operations. Handles safe deletion of images from both R2 storage and the database when they are no longer referenced.

### Files

#### `image-cleanup.ts`
Contains functions for checking image references and cleaning up unused images.

**Exports:**
- `isImageReferenced(db, imageId)` - Checks if an image is referenced anywhere
- `cleanupImageIfUnused(db, env, imageId)` - Deletes an image if not referenced
- `cleanupProductImages(db, env, productId)` - Cleans up all images for a deleted product

**Dependencies:**
- `../database/db` - Database utilities
- `../../db/schema` - Database schema (images, products, siteSettings, productImages tables)
- `drizzle-orm` - Query builders (`eq`, `and`, `or`)

**Database Tables Used:**
- `images` - Image metadata table
- `products` - Products table (checks `mainImageId`)
- `siteSettings` - Site settings table (checks `logoImageId`)
- `productImages` - Product-image associations table

**Environment Requirements:**
- `env.ASSETS` - Cloudflare R2 bucket binding for image storage

### Function Details

#### `isImageReferenced(db, imageId)`
Checks if an image is still referenced anywhere in the system by querying all possible reference points in parallel.

**Parameters:**
- `db: Database` - Database instance
- `imageId: string` - UUID of the image to check

**Returns:**
- `Promise<boolean>` - `true` if image is referenced, `false` if it's dangling

**Reference Checks:**
1. Product main images (`products.mainImageId`)
2. Site logos (`siteSettings.logoImageId`)
3. Product image associations (`productImages.imageId`)

**Performance:**
Uses `Promise.all()` to check all reference points in parallel for optimal performance.

#### `cleanupImageIfUnused(db, env, imageId)`
Safely deletes an image from both R2 storage and the database if it's no longer referenced. This function handles shared images correctly - if an image is used by multiple products, it won't be deleted until all references are removed.

**Parameters:**
- `db: Database` - Database instance
- `env: any` - Cloudflare environment (for R2 access)
- `imageId: string` - UUID of the image to potentially delete

**Returns:**
- `Promise<boolean>` - `true` if image was deleted, `false` if it's still referenced or doesn't exist

**Behavior:**
1. Verifies the image exists in the database
2. Checks if the image is still referenced using `isImageReferenced()`
3. If not referenced:
   - Deletes from R2 storage (`env.ASSETS.delete(image.r2Key)`)
   - Deletes from database (`images` table)
4. If referenced, logs and returns `false` without deletion

**Error Handling:**
- Catches and logs errors without throwing
- Returns `false` on failure (cleanup failures shouldn't break main operations)
- Logs warnings if R2 bucket is unavailable

**Logging:**
Provides detailed console logging for:
- Reference status checks
- R2 deletion operations
- Database deletion operations
- Errors and warnings

#### `cleanupProductImages(db, env, productId)`
Cleans up all images associated with a product when the product is deleted. This should be called **before** deleting the product record.

**Parameters:**
- `db: Database` - Database instance
- `env: any` - Cloudflare environment (for R2 access)
- `productId: string` - UUID of the product being deleted

**Returns:**
- `Promise<void>` - Resolves when cleanup is complete

**Behavior:**
1. Retrieves the product's `mainImageId` (if exists)
2. Retrieves all `productImages` entries for the product
3. Collects all unique image IDs to check
4. Calls `cleanupImageIfUnused()` for each image in parallel
5. Only deletes images that are not referenced elsewhere

**Error Handling:**
- Catches and logs errors without throwing
- Cleanup failures don't prevent product deletion

**Usage Pattern:**
```typescript
// Get image IDs before deletion
await cleanupProductImages(db, env, productId);

// Then delete the product
await db.delete(products).where(eq(products.id, productId));
```

---

## validation/

### Overview
Contains comprehensive Zod validation schemas for all API endpoints, request/response types, and query parameters. These schemas ensure type safety and runtime validation throughout the application.

### Files

#### `schemas.ts`
Defines all Zod validation schemas used across the application.

**Exports:**
- Schema objects for validation
- TypeScript type exports (inferred from schemas)

**Dependencies:**
- `zod` - Runtime type validation library

### Schema Categories

#### Product Schemas
- `ProductSchema` - Full product entity validation
- `CreateProductSchema` - Product creation request validation
- `UpdateProductSchema` - Product update request validation
- `GetProductsQuerySchema` - Product listing query parameters
- `ProductResponseSchema` - Single product response
- `ProductsResponseSchema` - Product list response

**Key Fields:**
- `id`, `tenantId`, `siteId`, `categoryId` - UUIDs
- `slug`, `title`, `description` - String fields with length constraints
- `status` - Enum: `'draft' | 'active' | 'archived'`
- `mainImageId` - Optional UUID
- `priceAmountCents` - Integer (price in cents)
- `currencyCode` - 3-character string
- `sku` - Required string
- `initialQuantity` - Optional integer (-1 = unlimited inventory)

#### Category Schemas
- `CategorySchema` - Full category entity validation
- `CreateCategorySchema` - Category creation request validation
- `UpdateCategorySchema` - Category update request validation
- `GetCategoriesQuerySchema` - Category listing query parameters
- `CategoryResponseSchema` - Single category response
- `CategoriesResponseSchema` - Category list response

**Key Fields:**
- `id`, `tenantId`, `siteId` - UUIDs
- `slug`, `name` - Required strings with length constraints
- `parentId` - Optional UUID for hierarchical categories

#### Tenant Schemas
- `TenantSchema` - Full tenant entity validation
- `CreateTenantSchema` - Tenant creation request validation

**Key Fields:**
- `id` - UUID
- `name` - Required string (1-255 characters)
- `createdAt` - Positive integer timestamp

#### User Schemas
- `UserSchema` - Full user entity validation
- `CreateUserSchema` - User creation request validation

**Key Fields:**
- `id`, `tenantId` - UUIDs
- `email` - Valid email format
- `role` - Enum: `'owner' | 'admin' | 'staff'`
- `password` - Strong password requirements:
  - Minimum 8 characters
  - At least one uppercase letter
  - At least one lowercase letter
  - At least one number
  - At least one special character

#### Authentication Schemas
- `LoginSchema` - Login request validation
- `RegisterSchema` - Registration request validation
- `RefreshTokenSchema` - Token refresh request validation
- `AuthResponseSchema` - Authentication response validation
- `JWTPayloadSchema` - JWT token payload validation

**Key Fields:**
- `email` - Valid email format
- `password` - String (login) or strong password (registration)
- `tenantName` - Required for registration
- `accessToken`, `refreshToken` - JWT strings
- `user`, `tenant` - User and tenant objects

#### Image Schemas
- `ImageSchema` - Full image entity validation
- `ImageResponseSchema` - Single image response
- `ImagesResponseSchema` - Image list response
- `UploadImageQuerySchema` - Image upload query parameters
- `GetImagesQuerySchema` - Image listing query parameters
- `RawImageParamsSchema` - Image retrieval parameters

**Key Fields:**
- `id`, `tenantId`, `siteId` - UUIDs
- `r2Key` - R2 storage key
- `name`, `contentType` - String fields
- `sizeBytes` - Non-negative integer

#### Order Schemas
- `OrderSchema` - Full order entity validation
- `CreateOrderSchema` - Order creation request validation
- `UpdateOrderStatusSchema` - Order status update validation
- `CancelOrderSchema` - Order cancellation validation
- `OrderItemSchema` - Order item entity validation
- `CreateOrderItemSchema` - Order item creation validation
- `GetOrdersQuerySchema` - Order listing query parameters
- `GetOrderParamsSchema` - Order retrieval parameters
- `OrderResponseSchema` - Single order response
- `OrderWithItemsResponseSchema` - Order with items response
- `OrdersResponseSchema` - Order list response
- `OrderWithPaymentResponseSchema` - Order with payment intent response

**Key Fields:**
- `id`, `tenantId`, `siteId`, `userId` - UUIDs
- `orderNumber` - String identifier
- `status` - Enum: `'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'`
- `paymentStatus` - Enum: `'unpaid' | 'pending' | 'succeeded' | 'failed' | 'refunded'`
- `currencyCode` - 3-character string
- `subtotalCents`, `taxCents`, `shippingCents`, `discountCents`, `totalCents` - Integer amounts
- `customerEmail`, `customerName` - Customer information
- `shippingAddress`, `billingAddress` - Address objects
- `stripePaymentIntentId` - Optional Stripe payment intent ID
- `stripeFeeCents` - Optional Stripe fee amount

**Address Schema:**
- `street`, `city`, `state`, `zip` - Required strings
- `street2` - Optional string
- `country` - 2-3 character ISO code

**Order Items:**
- `productId` - UUID
- `quantity` - Positive integer
- `unitPriceCents`, `totalPriceCents` - Integer amounts (fetched from database, not in create request)
- `productTitle` - String

#### Payment Schemas
- `ConfirmPaymentSchema` - Payment confirmation validation
- `PaymentIntentResponseSchema` - Payment intent response validation
- `TenantParamsSchema` - Tenant parameter validation

**Key Fields:**
- `paymentIntentId` - Required string
- `clientSecret` - Payment intent client secret
- `tenantId` - UUID

#### Stripe Finance Schemas
- `FinanceSnapshotSchema` - Financial snapshot validation
- `FinanceBalanceEntrySchema` - Balance entry validation
- `FinancePayoutSchema` - Payout validation
- `FinanceTransactionSchema` - Transaction validation
- `StripeAccountOverviewSchema` - Stripe account overview validation
- `CreateConnectedAccountSchema` - Connected account creation validation
- `CreateOnboardingLinkSchema` - Onboarding link creation validation
- `CreatePayoutSchema` - Payout creation validation
- `FinanceSnapshotResponseSchema` - Snapshot response validation
- `StripeAccountResponseSchema` - Account response validation
- `StripeOnboardingLinkResponseSchema` - Onboarding link response validation
- `PayoutResponseSchema` - Payout response validation
- `ForceRefreshQuerySchema` - Force refresh query parameter validation

**Key Fields:**
- `balances` - Object with `pending`, `available`, `instantAvailable` arrays
- `payouts` - Array of payout objects with status, amount, currency, method
- `transactions` - Array of transaction objects with type, amount, fee, net
- `stripeAccountId` - Stripe account identifier
- `chargesEnabled`, `payoutsEnabled`, `detailsSubmitted` - Boolean flags
- `requirements` - Object with `currentlyDue`, `disabledReason`, `dueBy`
- `stripeFeeHandling` - Enum: `'tenant_absorbs' | 'customer_pays'`

#### Inventory Schemas
- `InventorySchema` - Full inventory entity validation
- `CreateInventorySchema` - Inventory creation request validation
- `UpdateInventorySchema` - Inventory update request validation
- `GetInventoriesQuerySchema` - Inventory listing query parameters
- `GetInventoryParamsSchema` - Inventory retrieval parameters
- `InventoryResponseSchema` - Single inventory response
- `InventoriesResponseSchema` - Inventory list response

**Key Fields:**
- `id`, `tenantId`, `siteId`, `productId` - UUIDs
- `quantity` - Integer (minimum -1, where -1 = unlimited inventory)
- `safetyStock` - Non-negative integer

#### Tenant Settings Schemas
- `TenantTaxSettingsSchema` - Tax settings validation
- `UpdateTenantTaxSettingsSchema` - Tax settings update validation
- `TenantTaxSettingsResponseSchema` - Tax settings response validation
- `TenantPaymentSettingsSchema` - Payment settings validation
- `UpdateTenantPaymentSettingsSchema` - Payment settings update validation
- `TenantPaymentSettingsResponseSchema` - Payment settings response validation

**Key Fields:**
- `enabledStates` - Array of 2-character state codes
- `taxCalculationMethod` - Enum: `'manual' | 'stripe_tax'`
- `stripeFeeHandling` - Enum: `'tenant_absorbs' | 'customer_pays'`

#### Showcase Schemas
- `ShowcaseSchema` - Full showcase entity validation
- `CreateShowcaseSchema` - Showcase creation request validation
- `UpdateShowcaseSchema` - Showcase update request validation
- `GetShowcaseQuerySchema` - Showcase query parameters
- `ShowcaseResponseSchema` - Showcase response validation

**Key Fields:**
- `id`, `tenantId`, `siteId` - UUIDs
- `imageIds` - Array of image UUIDs
- `createdAt`, `updatedAt` - Positive integer timestamps

#### Utility Schemas
- `ErrorResponseSchema` - Error response validation
- `HealthResponseSchema` - Health check response validation

**Key Fields:**
- `error` - Error message string
- `details` - Optional error details
- `status` - Literal `'ok'`
- `timestamp` - ISO datetime string

### Type Exports
All schemas have corresponding TypeScript type exports using `z.infer<>`:
- `Product`, `CreateProduct`, `UpdateProduct`
- `Category`, `CreateCategory`, `UpdateCategory`
- `Tenant`, `CreateTenant`
- `User`, `CreateUser`
- `Login`, `Register`, `RefreshToken`, `AuthResponse`, `JWTPayload`
- `Image`, `ImageResponse`, `ImagesResponse`, `UploadImageQuery`, `GetImagesQuery`, `RawImageParams`
- `Order`, `CreateOrder`, `UpdateOrderStatus`, `CancelOrder`, `OrderItem`, `CreateOrderItem`
- `Address`, `GetOrdersQuery`, `GetOrderParams`, `OrderResponse`, `OrderWithItemsResponse`, `OrdersResponse`
- `ConfirmPayment`, `PaymentIntentResponse`, `OrderWithPaymentResponse`
- `TenantParams`, `FinanceSnapshot`, `FinanceSnapshotResponse`, `StripeAccountOverview`
- `CreateConnectedAccount`, `CreateOnboardingLink`, `CreatePayout`, `PayoutResponse`
- `Inventory`, `CreateInventory`, `UpdateInventory`, `InventoryResponse`, `InventoriesResponse`
- `GetInventoriesQuery`, `GetInventoryParams`
- `Showcase`, `CreateShowcase`, `UpdateShowcase`, `GetShowcaseQuery`, `ShowcaseResponse`
- `ErrorResponse`, `HealthResponse`

#### `index.ts`
Re-exports all validation schemas.

**Exports:**
- All exports from `./schemas`

---

## Usage Patterns

### Database Connection
```typescript
import { createDb } from './lib/database/db';

// In route handler
const db = createDb(env);
const products = await db.select().from(products).where(...);
```

### Image Cleanup
```typescript
import { cleanupImageIfUnused, cleanupProductImages } from './lib/images/image-cleanup';

// Clean up single image
await cleanupImageIfUnused(db, env, imageId);

// Clean up all product images (call before deleting product)
await cleanupProductImages(db, env, productId);
```

### Validation
```typescript
import { CreateProductSchema, ProductSchema } from './lib/validation/schemas';

// Validate request body
const validated = CreateProductSchema.parse(requestBody);

// Type inference
type Product = z.infer<typeof ProductSchema>;
```

---

## Dependencies

### External Packages
- `drizzle-orm` - Database ORM
- `zod` - Runtime type validation

### Internal Dependencies
- `../../db/schema` - Database schema definitions
- Cloudflare environment bindings:
  - `env.DB` - D1 database binding
  - `env.ASSETS` - R2 bucket binding

---

## Integration Points

This library is used extensively throughout the application:

- **Database utilities** (`database/`) are imported in:
  - All route handlers (`src/*/routes/*.ts`)
  - Service modules (`src/*/services/*.ts`)
  - Helper modules (`src/*/helpers/*.ts`)
  - Test files (`src/test/*.test.ts`)

- **Validation schemas** (`validation/`) are imported in:
  - All route handlers for request/response validation
  - Middleware for type checking
  - Helper functions for type safety

- **Image cleanup** (`images/`) is imported in:
  - Product routes (for cleanup on product deletion)
  - Image routes (for reference checking)

---

## Notes

- Database connection requires Cloudflare D1 binding configured in `wrangler.toml`
- Image cleanup requires Cloudflare R2 binding (`ASSETS`) configured
- All validation schemas use Zod for runtime type checking
- Type exports are automatically inferred from schemas using `z.infer<>`
- Image cleanup functions are designed to be safe and non-blocking (errors are logged, not thrown)

