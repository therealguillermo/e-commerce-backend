# Categories Module

## Overview

The Categories module provides a complete REST API for managing product categories in a multi-tenant e-commerce system. Categories support hierarchical structures (parent-child relationships) and are scoped to both tenants and sites, allowing for flexible organization of products.

## Directory Structure

```
catagories/
├── index.ts              # Module exports
├── routes/
│   └── categories.ts     # Route definitions and handlers
└── README.md            # This file
```

## Features

- **Hierarchical Categories**: Support for parent-child category relationships
- **Multi-tenant Isolation**: Categories are scoped by tenant and site
- **Public Read Access**: GET endpoints are publicly accessible
- **Authenticated Write Operations**: POST, PUT, DELETE require authentication
- **Slug Uniqueness**: Enforces unique slugs per tenant/site combination
- **Referential Integrity**: Prevents deletion of categories with subcategories

## API Endpoints

All endpoints are mounted at `/api/categories` in the main application.

### GET `/api/categories/`

Retrieve all categories for a specific site with pagination support.

**Authentication**: Public (no authentication required)

**Query Parameters**:
- `siteId` (required): UUID of the site
- `limit` (optional): Number of results per page (1-100, default: 50)
- `offset` (optional): Number of results to skip (default: 0)

**Response** (200):
```json
{
  "categories": [
    {
      "id": "uuid",
      "tenantId": "uuid",
      "siteId": "uuid",
      "slug": "string",
      "name": "string",
      "parentId": "uuid | null"
    }
  ]
}
```

**Error Responses**:
- `400`: Bad request (invalid site ID format)
- `500`: Internal server error

### GET `/api/categories/{id}`

Retrieve a single category by ID.

**Authentication**: Public (no authentication required)

**Path Parameters**:
- `id` (required): UUID of the category

**Response** (200):
```json
{
  "category": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "slug": "string",
    "name": "string",
    "parentId": "uuid | null"
  }
}
```

**Error Responses**:
- `400`: Invalid category ID format
- `404`: Category not found
- `500`: Internal server error

### POST `/api/categories/`

Create a new category.

**Authentication**: Required (Bearer token)

**Request Body**:
```json
{
  "siteId": "uuid",
  "slug": "string",
  "name": "string",
  "parentId": "uuid | null"  // optional
}
```

**Validation Rules**:
- `siteId`: Must be a valid UUID
- `slug`: Required, 1-255 characters, must be unique per tenant/site
- `name`: Required, 1-255 characters
- `parentId`: Optional UUID, must reference an existing category in the same tenant/site

**Response** (201):
```json
{
  "category": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "slug": "string",
    "name": "string",
    "parentId": "uuid | null"
  }
}
```

**Error Responses**:
- `400`: Bad request (invalid data or parent category not found)
- `401`: Unauthorized (missing or invalid authentication)
- `409`: Category slug already exists for this site
- `500`: Internal server error

**Business Logic**:
- Automatically sets `tenantId` from authenticated user's tenant
- Validates parent category exists and belongs to same tenant/site
- Generates UUID for new category ID

### PUT `/api/categories/{id}`

Update an existing category.

**Authentication**: Required (Bearer token)

**Path Parameters**:
- `id` (required): UUID of the category to update

**Request Body** (all fields optional):
```json
{
  "slug": "string",
  "name": "string",
  "parentId": "uuid | null"
}
```

**Validation Rules**:
- `slug`: 1-255 characters if provided, must be unique per tenant/site
- `name`: 1-255 characters if provided
- `parentId`: Must reference an existing category in the same tenant/site, cannot be self

**Response** (200):
```json
{
  "category": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "slug": "string",
    "name": "string",
    "parentId": "uuid | null"
  }
}
```

**Error Responses**:
- `400`: Bad request (invalid data, parent not found, or self-reference attempt)
- `401`: Unauthorized (missing or invalid authentication)
- `404`: Category not found
- `409`: Category slug already exists for this site
- `500`: Internal server error

**Business Logic**:
- Only allows updates to categories belonging to authenticated user's tenant
- Prevents setting a category as its own parent
- Validates parent category exists and belongs to same tenant/site
- Checks for slug conflicts before updating

### DELETE `/api/categories/{id}`

Delete a category.

**Authentication**: Required (Bearer token)

**Path Parameters**:
- `id` (required): UUID of the category to delete

**Response** (200):
```json
{
  "message": "Category deleted successfully"
}
```

**Error Responses**:
- `400`: Cannot delete category with subcategories
- `401`: Unauthorized (missing or invalid authentication)
- `404`: Category not found
- `500`: Internal server error

**Business Logic**:
- Only allows deletion of categories belonging to authenticated user's tenant
- Prevents deletion if category has child categories (subcategories)
- Requires deletion of all subcategories before parent can be deleted

### GET `/api/categories/hierarchy/{siteId}`

Retrieve the hierarchical structure of categories for a site.

**Authentication**: Public (no authentication required, but uses tenant context if available)

**Path Parameters**:
- `siteId` (required): UUID of the site

**Response** (200):
```json
{
  "categories": [
    {
      "id": "uuid",
      "tenantId": "uuid",
      "siteId": "uuid",
      "slug": "string",
      "name": "string",
      "parentId": "uuid | null",
      "children": [
        // nested category objects
      ]
    }
  ]
}
```

**Error Responses**:
- `400`: Bad request (invalid site ID format)
- `500`: Internal server error

**Business Logic**:
- Returns only root categories (categories without parents) at the top level
- Each category includes a `children` array with nested subcategories
- Builds the hierarchy by mapping parent-child relationships

## Database Schema

The categories are stored in the `categories` table with the following structure:

```typescript
{
  id: string (UUID, primary key)
  tenantId: string (UUID, foreign key → tenants.id, cascade delete)
  siteId: string (UUID, foreign key → sites.id, cascade delete)
  slug: string (required, max 255 chars)
  name: string (required, max 255 chars)
  parentId: string | null (UUID, self-referential foreign key → categories.id)
}
```

**Constraints**:
- Unique index on `(tenantId, siteId, slug)` - ensures slug uniqueness per tenant/site
- Foreign key constraint on `parentId` referencing `categories.id`
- Cascade delete: Deleting a tenant or site deletes all associated categories
- Restrict delete: Products reference categories, preventing deletion if products exist (enforced at product level)

## Dependencies

### Internal Dependencies

- **`../../lib/database/db`**: Database connection factory (`createDb`)
- **`../../db/schema`**: Database schema definitions (`categories` table)
- **`../../lib/validation/schemas`**: Zod validation schemas:
  - `CreateCategorySchema`
  - `UpdateCategorySchema`
  - `GetCategoriesQuerySchema`
  - `CategoryResponseSchema`
  - `CategoriesResponseSchema`
  - `ErrorResponseSchema`
- **`../../auth/middleware/auth`**: Authentication middleware (`authMiddleware`, `enforceTenantIsolation`)
- **`../../auth/helpers/auth-helper`**: Authentication helper (`requireAuth`)

### External Dependencies

- **`@hono/zod-openapi`**: OpenAPI route definitions (`OpenAPIHono`, `createRoute`)
- **`zod`**: Schema validation (`z`)
- **`drizzle-orm`**: Database query builder (`eq`, `and`)

## Authentication & Authorization

### Public Endpoints
- `GET /api/categories/` - List categories
- `GET /api/categories/{id}` - Get single category
- `GET /api/categories/hierarchy/{siteId}` - Get category hierarchy

### Protected Endpoints
- `POST /api/categories/` - Create category
- `PUT /api/categories/{id}` - Update category
- `DELETE /api/categories/{id}` - Delete category

**Authentication Flow**:
1. Protected endpoints check for `Authorization: Bearer <token>` header
2. Token is validated using `requireAuth()` helper
3. User's `tenantId` is extracted from token payload
4. All write operations enforce tenant isolation (users can only modify their tenant's categories)

## Integration

The categories module is integrated into the main application in `src/index.ts`:

```typescript
import { categories } from './catagories';
// ...
app.route('/api/categories', categories);
```

## Related Modules

- **Products**: Products reference categories via `categoryId` field
- **Sites**: Categories are scoped to sites
- **Tenants**: Categories are scoped to tenants
- **Database**: Uses Drizzle ORM for database operations

## Error Handling

All endpoints follow consistent error handling patterns:

- **400 Bad Request**: Invalid input data, validation failures, business rule violations
- **401 Unauthorized**: Missing or invalid authentication token
- **404 Not Found**: Resource doesn't exist or doesn't belong to user's tenant
- **409 Conflict**: Slug uniqueness violation
- **500 Internal Server Error**: Unexpected server errors

Error responses follow this format:
```json
{
  "error": "Error message description"
}
```

## Notes

- The directory name is `catagories` (with a typo) but the API endpoints use `/categories` (correct spelling)
- Category slugs must be unique per tenant/site combination, not globally
- The hierarchy endpoint builds the tree structure in memory after fetching all categories
- Categories cannot be deleted if they have child categories, ensuring referential integrity
- When a category is deleted, it cascades to related product_category junction table entries (if any)

