# Products Module

The Products module provides a complete CRUD API for managing products in the e-commerce system. Products are the core entities that represent items available for purchase, with support for pricing, inventory, categories, and images.

## Overview

This module handles all product-related operations including creation, retrieval, updates, and deletion. Products are scoped to tenants and sites, ensuring proper multi-tenancy isolation. The module enforces authentication for write operations while allowing public read access for storefront functionality.

## Directory Structure

```
src/products/
├── index.ts              # Module exports
├── routes/
│   └── products.ts       # Product route handlers and OpenAPI definitions
└── README.md             # This file
```

## API Endpoints

All endpoints are mounted under `/api/products` in the main application.

### GET `/api/products`

Retrieve a list of products with optional filtering.

**Authentication**: Public (no authentication required)

**Query Parameters**:
- `tenantId` (required, UUID): The tenant ID to filter products
- `siteId` (optional, UUID): Filter products by site
- `categoryId` (optional, UUID): Filter products by category
- `limit` (optional, number): Maximum number of products to return (default: 50)
- `offset` (optional, number): Number of products to skip for pagination (default: 0)

**Response** (200 OK):
```json
{
  "products": [
    {
      "id": "uuid",
      "tenantId": "uuid",
      "siteId": "uuid",
      "categoryId": "uuid",
      "slug": "product-slug",
      "title": "Product Title",
      "description": "Product description",
      "status": "active",
      "mainImageId": "uuid" | null,
      "priceAmountCents": 1999,
      "currencyCode": "USD",
      "sku": "SKU-001",
      "createdAt": 1234567890,
      "updatedAt": 1234567890,
      "deletedAt": null
    }
  ]
}
```

**Error Responses**:
- `400 Bad Request`: Invalid query parameters or category not found
- `500 Internal Server Error`: Server error

**Behavior**:
- Validates that `categoryId` exists and belongs to the specified tenant/site if provided
- Returns products filtered by tenant (required), and optionally by site and/or category
- Supports pagination via `limit` and `offset` parameters

---

### GET `/api/products/{id}`

Retrieve a single product by its ID.

**Authentication**: Public (no authentication required)

**Path Parameters**:
- `id` (required, UUID): The product ID

**Response** (200 OK):
```json
{
  "product": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "categoryId": "uuid",
    "slug": "product-slug",
    "title": "Product Title",
    "description": "Product description",
    "status": "active",
    "mainImageId": "uuid" | null,
    "priceAmountCents": 1999,
    "currencyCode": "USD",
    "sku": "SKU-001",
    "createdAt": 1234567890,
    "updatedAt": 1234567890,
    "deletedAt": null
  }
}
```

**Error Responses**:
- `400 Bad Request`: Invalid product ID format
- `404 Not Found`: Product not found
- `500 Internal Server Error`: Server error

---

### POST `/api/products`

Create a new product.

**Authentication**: Required (Bearer token)

**Request Body**:
```json
{
  "siteId": "uuid",
  "categoryId": "uuid",           // Optional - defaults to "Main" category
  "slug": "product-slug",
  "title": "Product Title",
  "description": "Product description",  // Optional
  "status": "draft",              // Optional, default: "draft"
  "mainImageId": "uuid",          // Optional, nullable
  "priceAmountCents": 1999,       // Required, price in cents (>= 0)
  "currencyCode": "USD",          // Optional, default: "USD"
  "sku": "SKU-001",               // Required
  "initialQuantity": 100          // Optional, creates inventory record if provided
}
```

**Response** (201 Created):
```json
{
  "product": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "categoryId": "uuid",
    "slug": "product-slug",
    "title": "Product Title",
    "description": "Product description",
    "status": "draft",
    "mainImageId": "uuid" | null,
    "priceAmountCents": 1999,
    "currencyCode": "USD",
    "sku": "SKU-001",
    "createdAt": 1234567890,
    "updatedAt": 1234567890,
    "deletedAt": null
  }
}
```

**Error Responses**:
- `400 Bad Request`: Invalid input data, category not found, or image not found
- `401 Unauthorized`: Missing or invalid authentication token
- `403 Forbidden`: Attempting to create product for different tenant
- `500 Internal Server Error`: Server error

**Behavior**:
- Automatically sets `tenantId` from authenticated user (cannot be overridden)
- If `categoryId` is not provided, automatically creates or retrieves a "Main" category for the site
- Validates that provided `categoryId` exists and belongs to the tenant/site
- Validates that provided `mainImageId` exists and belongs to the tenant/site
- Creates an inventory record if `initialQuantity` is provided (including -1 for unlimited inventory)
- If `initialQuantity` is undefined, no inventory record is created (inventory is optional)

---

### PUT `/api/products/{id}`

Update an existing product.

**Authentication**: Required (Bearer token)

**Path Parameters**:
- `id` (required, UUID): The product ID

**Request Body** (all fields optional):
```json
{
  "categoryId": "uuid",
  "slug": "new-slug",
  "title": "Updated Title",
  "description": "Updated description",
  "status": "active",
  "mainImageId": "uuid" | null,
  "priceAmountCents": 2499,
  "currencyCode": "USD",
  "sku": "SKU-002"
}
```

**Response** (200 OK):
```json
{
  "product": {
    // Updated product object
  }
}
```

**Error Responses**:
- `400 Bad Request`: Invalid input data, category not found, or image not found
- `401 Unauthorized`: Missing or invalid authentication token
- `403 Forbidden`: Product belongs to different tenant
- `404 Not Found`: Product not found
- `500 Internal Server Error`: Server error

**Behavior**:
- Only updates fields provided in the request body
- Validates tenant ownership before allowing updates
- Validates `categoryId` if being updated
- Validates `mainImageId` if being updated
- Automatically cleans up old main image if it's changed and no longer referenced
- Updates `updatedAt` timestamp automatically

---

### DELETE `/api/products/{id}`

Delete a product.

**Authentication**: Required (Bearer token)

**Path Parameters**:
- `id` (required, UUID): The product ID

**Response** (200 OK):
```json
{
  "message": "Product deleted successfully"
}
```

**Error Responses**:
- `400 Bad Request`: Invalid product ID format
- `401 Unauthorized`: Missing or invalid authentication token
- `403 Forbidden`: Product belongs to different tenant
- `404 Not Found`: Product not found
- `500 Internal Server Error`: Server error

**Behavior**:
- Validates tenant ownership before deletion
- Collects all image references (mainImageId and product_images entries) before deletion
- Deletes the product (cascade deletes product_images entries)
- Automatically cleans up images that are no longer referenced by any product or site
- Images are only deleted if they're not referenced elsewhere in the system

## Data Model

### Product Schema

Products are stored in the `products` table with the following structure:

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | UUID | Primary Key | Unique product identifier |
| `tenantId` | UUID | Foreign Key → tenants.id | Tenant that owns the product |
| `siteId` | UUID | Foreign Key → sites.id | Site the product belongs to |
| `categoryId` | UUID | Foreign Key → categories.id | Product category |
| `slug` | String | Unique per tenant+site | URL-friendly identifier |
| `title` | String | Required, max 255 chars | Product title |
| `description` | String | Optional | Product description |
| `status` | Enum | 'draft', 'active', 'archived' | Product status |
| `mainImageId` | UUID | Foreign Key → images.id, nullable | Main product image |
| `priceAmountCents` | Integer | Required, >= 0 | Price in cents |
| `currencyCode` | String | Default: 'USD', length 3 | ISO 4217 currency code |
| `sku` | String | Required, unique per tenant+site | Stock Keeping Unit |
| `createdAt` | Integer | Auto-generated | Unix timestamp |
| `updatedAt` | Integer | Auto-updated | Unix timestamp |
| `deletedAt` | Integer | Optional | Soft delete timestamp |

**Unique Constraints**:
- `(tenantId, siteId, slug)` - Ensures unique slugs per site
- `(tenantId, siteId, sku)` - Ensures unique SKUs per site

**Database Constraints**:
- `status` must be one of: 'draft', 'active', 'archived'
- `priceAmountCents` must be >= 0
- `currencyCode` must be 'USD' or exactly 3 characters

## Dependencies

### Internal Dependencies

- **Database** (`src/lib/database/db.ts`): Database connection factory
- **Schema** (`src/db/schema.ts`): Database table definitions
  - `products` table
  - `categories` table
  - `images` table
  - `productImages` table
  - `inventory` table
- **Validation** (`src/lib/validation/schemas.ts`): Zod validation schemas
  - `CreateProductSchema`
  - `UpdateProductSchema`
  - `GetProductsQuerySchema`
  - `ProductResponseSchema`
  - `ProductsResponseSchema`
  - `ErrorResponseSchema`
- **Authentication** (`src/auth/helpers/auth-helper.ts`): Authentication utilities
  - `requireAuth()` - Validates JWT token and returns user
- **Image Cleanup** (`src/lib/images/image-cleanup.ts`): Image management utilities
  - `cleanupImageIfUnused()` - Safely deletes images that are no longer referenced

### External Dependencies

- **@hono/zod-openapi**: OpenAPI route definitions and validation
- **zod**: Schema validation
- **drizzle-orm**: Database query builder
- **hono**: Web framework

## Key Features

### 1. Multi-Tenancy Isolation

All product operations enforce tenant isolation:
- Products can only be created/updated/deleted by users belonging to the product's tenant
- Read operations filter by `tenantId` to prevent cross-tenant data access
- `tenantId` is automatically set from the authenticated user and cannot be overridden

### 2. Automatic Category Management

When creating a product without a `categoryId`:
- The system automatically creates or retrieves a "Main" category for the site
- This ensures all products have a valid category assignment
- The "Main" category has `slug: 'main'` and `name: 'Main'`

### 3. Image Management

- Products can have a `mainImageId` that references an image
- Images are validated to belong to the same tenant/site before assignment
- When a product is deleted or its main image is changed, unused images are automatically cleaned up
- Image cleanup checks if images are referenced elsewhere before deletion

### 4. Inventory Integration

- Products can optionally have inventory records
- If `initialQuantity` is provided during creation, an inventory record is created
- Supports unlimited inventory (`initialQuantity: -1`)
- If `initialQuantity` is undefined, no inventory record is created

### 5. Public Read Access

- GET endpoints are publicly accessible (no authentication required)
- This enables storefront functionality without requiring user authentication
- Write operations (POST, PUT, DELETE) require authentication

### 6. Soft Deletes

- Products support soft deletion via the `deletedAt` field
- Currently, DELETE endpoint performs hard deletes, but schema supports soft deletes

## Error Handling

All endpoints follow consistent error response patterns:

```json
{
  "error": "Error message description"
}
```

Common error scenarios:
- **400 Bad Request**: Invalid input validation, missing required fields, invalid UUIDs
- **401 Unauthorized**: Missing or invalid authentication token
- **403 Forbidden**: Attempting to access/modify resources from different tenant
- **404 Not Found**: Resource doesn't exist
- **500 Internal Server Error**: Unexpected server errors

## Usage Examples

### Create a Product

```typescript
const response = await fetch('/api/products', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer <token>'
  },
  body: JSON.stringify({
    siteId: 'site-uuid',
    slug: 'awesome-product',
    title: 'Awesome Product',
    description: 'This is an awesome product',
    status: 'active',
    priceAmountCents: 1999,
    currencyCode: 'USD',
    sku: 'AP-001',
    initialQuantity: 100
  })
});
```

### Get Products with Filters

```typescript
const response = await fetch(
  '/api/products?tenantId=tenant-uuid&siteId=site-uuid&categoryId=category-uuid&limit=20&offset=0'
);
```

### Update Product

```typescript
const response = await fetch('/api/products/product-uuid', {
  method: 'PUT',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer <token>'
  },
  body: JSON.stringify({
    title: 'Updated Product Title',
    priceAmountCents: 2499,
    status: 'active'
  })
});
```

## Related Modules

- **Categories** (`src/catagories/`): Manages product categories
- **Images** (`src/images/`): Handles image uploads and storage
- **Inventory** (`src/inventory/`): Manages product inventory levels
- **Orders** (`src/orders/`): Uses products when creating orders
- **Auth** (`src/auth/`): Provides authentication for write operations

## Notes

- Product slugs must be unique within a tenant+site combination
- Product SKUs must be unique within a tenant+site combination
- When deleting a product, all associated `product_images` entries are cascade deleted
- Product deletion triggers automatic cleanup of unreferenced images
- The `categoryId` foreign key has `onDelete: "restrict"`, preventing category deletion if products reference it

