# Inventory Module

## Overview

The Inventory module provides RESTful API endpoints for managing product inventory within a multi-tenant e-commerce system. It handles tracking stock quantities, safety stock levels, and supports unlimited inventory scenarios. The module enforces tenant isolation and integrates with the order processing system to automatically deduct inventory when orders are created.

## Directory Structure

```
src/inventory/
├── index.ts              # Module exports
├── routes/
│   └── inventory.ts      # API route handlers
└── README.md             # This file
```

## API Endpoints

All endpoints are prefixed with `/api/inventory` and require authentication via Bearer token in the `Authorization` header.

### GET `/api/inventory`

List inventory records for the authenticated tenant.

**Query Parameters:**
- `siteId` (optional, UUID): Filter by site ID
- `productId` (optional, UUID): Filter by product ID
- `limit` (optional, number): Maximum number of records to return
- `offset` (optional, number): Number of records to skip for pagination

**Response (200 OK):**
```json
{
  "inventories": [
    {
      "id": "uuid",
      "tenantId": "uuid",
      "siteId": "uuid",
      "productId": "uuid",
      "quantity": 100,
      "safetyStock": 10
    }
  ],
  "total": 1
}
```

**Error Responses:**
- `401 Unauthorized`: Missing or invalid authentication token
- `500 Internal Server Error`: Server error occurred

**Behavior:**
- Returns all inventory records scoped to the authenticated user's tenant
- Results are ordered by ID in descending order (newest first)
- Supports filtering by `siteId` and/or `productId`
- Supports pagination via `limit` and `offset` query parameters
- Returns total count of matching records (before pagination)

---

### GET `/api/inventory/{productId}`

Get inventory record for a specific product.

**Path Parameters:**
- `productId` (required, UUID): The product ID

**Response (200 OK):**
```json
{
  "inventory": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "productId": "uuid",
    "quantity": 100,
    "safetyStock": 10
  }
}
```

**Error Responses:**
- `401 Unauthorized`: Missing or invalid authentication token
- `404 Not Found`: Product or inventory record not found, or access denied
- `500 Internal Server Error`: Server error occurred

**Behavior:**
- Verifies that the product belongs to the authenticated user's tenant
- Returns the inventory record for the specified product
- Returns 404 if product doesn't exist or doesn't belong to the tenant
- Returns 404 if no inventory record exists for the product

---

### POST `/api/inventory`

Create a new inventory record for a product.

**Request Body:**
```json
{
  "siteId": "uuid",
  "productId": "uuid",
  "quantity": 100,
  "safetyStock": 0
}
```

**Request Schema:**
- `siteId` (required, UUID): Site ID (must match product's site)
- `productId` (required, UUID): Product ID
- `quantity` (required, integer, min: -1): Stock quantity (-1 = unlimited inventory)
- `safetyStock` (optional, integer, min: 0, default: 0): Minimum stock level before reordering

**Response (201 Created):**
```json
{
  "inventory": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "productId": "uuid",
    "quantity": 100,
    "safetyStock": 0
  }
}
```

**Error Responses:**
- `400 Bad Request`: 
  - Product not found or doesn't belong to tenant/site
  - Inventory record already exists (use PUT to update)
- `401 Unauthorized`: Missing or invalid authentication token
- `500 Internal Server Error`: Server error occurred

**Behavior:**
- Verifies that the product exists and belongs to the authenticated user's tenant and site
- Checks that no inventory record already exists for the product (enforces uniqueness)
- Creates a new inventory record with auto-generated UUID
- Sets `tenantId` automatically from authenticated user
- Defaults `safetyStock` to 0 if not provided

---

### PUT `/api/inventory/{productId}`

Update an existing inventory record for a product.

**Path Parameters:**
- `productId` (required, UUID): The product ID

**Request Body:**
```json
{
  "quantity": 150,
  "safetyStock": 15
}
```

**Request Schema:**
- `quantity` (optional, integer, min: -1): Stock quantity (-1 = unlimited inventory)
- `safetyStock` (optional, integer, min: 0): Minimum stock level before reordering

**Response (200 OK):**
```json
{
  "inventory": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "productId": "uuid",
    "quantity": 150,
    "safetyStock": 15
  }
}
```

**Error Responses:**
- `400 Bad Request`: 
  - Database constraint violation
  - Invalid request data
- `401 Unauthorized`: Missing or invalid authentication token
- `404 Not Found`: Product or inventory record not found, or access denied
- `500 Internal Server Error`: Server error occurred

**Behavior:**
- Verifies that the product belongs to the authenticated user's tenant
- Verifies that an inventory record exists for the product
- Updates only the fields provided in the request body (partial updates supported)
- Returns the updated inventory record
- Validates database constraints (quantity >= -1, safetyStock >= 0)

---

## Data Model

### Inventory Record

```typescript
{
  id: string;              // UUID, primary key
  tenantId: string;        // UUID, foreign key to tenants.id
  siteId: string;          // UUID, foreign key to sites.id
  productId: string;       // UUID, foreign key to products.id
  quantity: number;         // Integer, >= -1 (-1 = unlimited inventory)
  safetyStock: number;      // Integer, >= 0, default: 0
}
```

### Database Constraints

- **Unique Constraint**: One inventory record per `(tenantId, siteId, productId)` combination
- **Quantity Constraint**: `quantity >= -1` (-1 represents unlimited inventory)
- **Safety Stock Constraint**: `safetyStock >= 0`
- **Foreign Keys**: 
  - `tenantId` references `tenants.id` (cascade delete)
  - `siteId` references `sites.id` (cascade delete)
  - `productId` references `products.id` (cascade delete)

### Special Values

- **Unlimited Inventory**: `quantity = -1` means the product has unlimited stock
- **No Inventory Record**: If a product has no inventory record, it's treated as having unlimited inventory during order processing

---

## Authentication & Authorization

All endpoints require authentication via Bearer token:

```
Authorization: Bearer <access_token>
```

The authentication middleware (`requireAuth` from `src/auth/helpers/auth-helper.ts`) validates the token and extracts:
- `userId`: Authenticated user's ID
- `tenantId`: User's tenant ID (used for data isolation)
- `email`: User's email
- `role`: User's role (owner|admin|staff)

All inventory operations are automatically scoped to the authenticated user's tenant. Users can only access inventory records belonging to their tenant.

---

## Dependencies

### Internal Dependencies

1. **Database** (`src/lib/database/db.ts`)
   - Uses `createDb()` to create database connection
   - Accesses `inventory` and `products` tables from `src/db/schema.ts`

2. **Validation Schemas** (`src/lib/validation/schemas.ts`)
   - `CreateInventorySchema`: Validates POST request body
   - `UpdateInventorySchema`: Validates PUT request body
   - `GetInventoriesQuerySchema`: Validates GET query parameters
   - `GetInventoryParamsSchema`: Validates GET path parameters
   - `InventoryResponseSchema`: Validates single inventory response
   - `InventoriesResponseSchema`: Validates list inventory response
   - `ErrorResponseSchema`: Validates error responses

3. **Authentication** (`src/auth/helpers/auth-helper.ts`)
   - `requireAuth()`: Validates authentication token and returns user context

4. **Database Schema** (`src/db/schema.ts`)
   - `inventory` table definition
   - `products` table definition (for validation)

### External Dependencies

- `@hono/zod-openapi`: OpenAPI route definitions and validation
- `zod`: Schema validation
- `drizzle-orm`: Database query builder and ORM

---

## Integration with Other Modules

### Orders Module

The inventory module integrates closely with the orders system:

1. **Order Creation** (`src/orders/helpers/inventory-helpers.ts`):
   - `checkInventory()`: Validates inventory availability before order creation
   - `deductInventoryOnOrder()`: Automatically deducts inventory quantities when orders are created
   - Products with `quantity = -1` (unlimited) or no inventory record are skipped

2. **Order Cancellation/Refund**:
   - `restoreInventory()`: Restores inventory quantities when orders are cancelled or refunded
   - Creates inventory records if they don't exist during restoration

3. **Inventory Behavior**:
   - If no inventory record exists for a product, it's treated as unlimited inventory
   - If `quantity = -1`, inventory is treated as unlimited
   - Inventory checks are performed before order creation to prevent overselling

### Products Module

- Inventory records reference products via `productId`
- When creating inventory, the system validates that the product exists and belongs to the tenant/site
- Products can exist without inventory records (treated as unlimited inventory)

---

## Business Rules

1. **Tenant Isolation**: All inventory operations are scoped to the authenticated user's tenant
2. **Uniqueness**: Only one inventory record per product per site per tenant
3. **Unlimited Inventory**: `quantity = -1` represents unlimited stock
4. **Optional Inventory**: Products don't require inventory records (treated as unlimited if missing)
5. **Safety Stock**: Optional minimum stock level for reorder alerts (doesn't affect order processing)
6. **Automatic Deduction**: Inventory is automatically deducted when orders are created
7. **Automatic Restoration**: Inventory is restored when orders are cancelled or refunded

---

## Error Handling

All endpoints follow consistent error handling:

- **401 Unauthorized**: Returned when authentication fails or token is missing/invalid
- **400 Bad Request**: Returned for validation errors or business rule violations
- **404 Not Found**: Returned when requested resource doesn't exist or access is denied
- **500 Internal Server Error**: Returned for unexpected server errors

Error responses follow this format:
```json
{
  "error": "Error message",
  "details": "Additional error details (optional)"
}
```

---

## Example Usage

### Create Inventory Record

```bash
curl -X POST https://api.example.com/api/inventory \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "siteId": "site-uuid",
    "productId": "product-uuid",
    "quantity": 100,
    "safetyStock": 10
  }'
```

### List Inventory Records

```bash
curl -X GET "https://api.example.com/api/inventory?siteId=site-uuid&limit=10&offset=0" \
  -H "Authorization: Bearer <token>"
```

### Get Inventory for Product

```bash
curl -X GET https://api.example.com/api/inventory/product-uuid \
  -H "Authorization: Bearer <token>"
```

### Update Inventory

```bash
curl -X PUT https://api.example.com/api/inventory/product-uuid \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "quantity": 150,
    "safetyStock": 15
  }'
```

---

## Notes

- Inventory records are automatically deleted when their associated product, site, or tenant is deleted (cascade delete)
- The system supports unlimited inventory (`quantity = -1`) for products that don't need stock tracking
- Safety stock is informational only and doesn't prevent orders from being placed
- Inventory quantities can be negative (down to -1) to allow overselling scenarios
- All timestamps in the database are stored as Unix epoch seconds (integers)

