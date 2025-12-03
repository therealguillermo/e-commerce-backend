# Sites Module

The Sites module provides CRUD operations for managing sites (storefronts) within a multi-tenant e-commerce system. Each tenant can have multiple sites, and each site represents a distinct storefront with its own configuration, products, categories, and orders.

## Overview

Sites are the top-level organizational unit for storefronts in the platform. When a site is created, it automatically:
- Seeds a default site configuration template
- Creates a default "Main" category
- Establishes tenant isolation boundaries

## API Endpoints

All endpoints are mounted at `/api/sites` and require authentication.

### List Sites

**GET** `/api/sites`

Retrieves all sites belonging to the authenticated tenant.

**Authentication**: Required (Bearer token)

**Response** (200 OK):
```json
{
  "sites": [
    {
      "id": "uuid",
      "tenantId": "uuid",
      "slug": "my-store",
      "title": "My Store",
      "url": "https://mystore.com",
      "createdAt": 1234567890
    }
  ]
}
```

**Error Responses**:
- `500` - Internal server error

---

### Get Site

**GET** `/api/sites/{id}`

Retrieves a single site by ID. The site must belong to the authenticated tenant.

**Authentication**: Required (Bearer token)

**Path Parameters**:
- `id` (string, UUID) - The site ID

**Response** (200 OK):
```json
{
  "site": {
    "id": "uuid",
    "tenantId": "uuid",
    "slug": "my-store",
    "title": "My Store",
    "url": "https://mystore.com",
    "createdAt": 1234567890
  }
}
```

**Error Responses**:
- `404` - Site not found (or doesn't belong to tenant)
- `500` - Internal server error

---

### Create Site

**POST** `/api/sites`

Creates a new site for the authenticated tenant. This operation:
1. Creates the site record
2. Seeds a default site configuration using `minimalStoreTemplate()`
3. Creates a default "Main" category with slug "main"

**Authentication**: Required (Bearer token)

**Request Body**:
```json
{
  "slug": "my-store",           // Required, must be unique per tenant
  "title": "My Store",           // Optional
  "url": "https://mystore.com"  // Optional, must be valid URL if provided
}
```

**Response** (201 Created):
```json
{
  "site": {
    "id": "uuid",
    "tenantId": "uuid",
    "slug": "my-store",
    "title": "My Store",
    "url": "https://mystore.com",
    "createdAt": 1234567890
  }
}
```

**Error Responses**:
- `400` - Bad request (invalid input)
- `409` - Site slug already exists for this tenant
- `500` - Internal server error

**Notes**:
- The slug must be unique within the tenant's sites
- If site config seeding fails, the site is still created (error is logged)
- If default category creation fails, the site creation is rolled back
- The default category will be auto-created on first product creation if it doesn't exist

---

### Update Site

**PUT** `/api/sites/{id}`

Updates an existing site. Only site owners can update sites.

**Authentication**: Required (Bearer token)
**Authorization**: Owner role required

**Path Parameters**:
- `id` (string, UUID) - The site ID

**Request Body**:
```json
{
  "slug": "updated-slug",        // Optional, must be unique per tenant
  "title": "Updated Title",       // Optional, nullable
  "url": "https://newurl.com"    // Optional, nullable, must be valid URL if provided
}
```

**Response** (200 OK):
```json
{
  "site": {
    "id": "uuid",
    "tenantId": "uuid",
    "slug": "updated-slug",
    "title": "Updated Title",
    "url": "https://newurl.com",
    "createdAt": 1234567890
  }
}
```

**Error Responses**:
- `403` - Insufficient permissions (not owner)
- `404` - Site not found (or doesn't belong to tenant)
- `409` - Site slug already exists for this tenant
- `500` - Internal server error

**Notes**:
- Only fields provided in the request body are updated
- Slug uniqueness is validated if the slug is being changed
- Setting `title` or `url` to `null` explicitly sets them to null

---

### Delete Site

**DELETE** `/api/sites/{id}`

Deletes a site. Only site owners can delete sites.

**Authentication**: Required (Bearer token)
**Authorization**: Owner role required

**Path Parameters**:
- `id` (string, UUID) - The site ID

**Response** (200 OK):
```json
{
  "message": "Site deleted successfully"
}
```

**Error Responses**:
- `403` - Insufficient permissions (not owner)
- `404` - Site not found (or doesn't belong to tenant)
- `500` - Internal server error

**Notes**:
- Deletion is cascaded to related resources (categories, products, orders, etc.) based on database foreign key constraints
- This operation cannot be undone

---

## Database Schema

The module uses the `sites` table from the database schema:

```typescript
{
  id: string (UUID, primary key)
  tenantId: string (UUID, foreign key to tenants.id, cascade delete)
  slug: string (unique per tenant)
  title: string | null
  url: string | null
  createdAt: number (Unix timestamp)
}
```

**Constraints**:
- `slug` must be unique per tenant (enforced by `sitesTenantSlugUnique` index)
- `tenantId` references `tenants.id` with cascade delete
- `createdAt` defaults to current Unix timestamp

---

## Dependencies

### Internal Dependencies

1. **Database** (`src/lib/database/db.ts`)
   - Uses `createDb()` to create database connection from environment

2. **Schema** (`src/db/schema.ts`)
   - Uses `sites` table definition
   - Uses `categories` table for default category creation

3. **Authentication Middleware** (`src/auth/middleware/auth.ts`)
   - `authMiddleware` - Validates Bearer token and extracts user info
   - `enforceTenantIsolation` - Ensures user can only access their tenant's data

4. **Site Builder Services** (`src/siteBuilder/services/siteConfig.ts`)
   - `updateSiteConfig()` - Seeds default site configuration on site creation

5. **Site Builder Templates** (`src/siteBuilder/templates.ts`)
   - `minimalStoreTemplate()` - Provides default site configuration template

### External Dependencies

- `@hono/zod-openapi` - OpenAPI route definitions and validation
- `zod` - Schema validation
- `drizzle-orm` - Database query builder and ORM

---

## Authentication & Authorization

All routes require authentication via Bearer token in the `Authorization` header:

```
Authorization: Bearer <jwt_token>
```

**Tenant Isolation**:
- All operations are automatically scoped to the authenticated user's tenant
- Users cannot access or modify sites belonging to other tenants
- The `userTenantId` is extracted from the JWT payload and used for all queries

**Role-Based Access**:
- **List/Get**: All authenticated users can list and view sites in their tenant
- **Create**: All authenticated users can create sites in their tenant
- **Update/Delete**: Only users with `owner` role can update or delete sites

---

## Business Logic

### Site Creation Flow

1. **Validation**: Validates slug uniqueness within tenant
2. **Site Creation**: Creates site record with generated UUID
3. **Config Seeding**: Attempts to seed default site config (non-blocking)
4. **Category Creation**: Creates default "Main" category
5. **Error Handling**: If category creation fails, attempts site cleanup

### Slug Uniqueness

- Slugs must be unique per tenant (not globally unique)
- Uniqueness is enforced at the database level via unique index
- Uniqueness is also checked in application code before insert/update
- Conflict returns HTTP 409 status code

### Default Category

- Every site gets a default "Main" category with slug "main"
- If category creation fails during site creation, the site creation is rolled back
- The category is used as the default category for products

---

## Error Handling

All endpoints follow consistent error handling:

- **400 Bad Request**: Invalid input data (validation errors)
- **401 Unauthorized**: Missing or invalid authentication token
- **403 Forbidden**: Insufficient permissions (role-based access)
- **404 Not Found**: Site doesn't exist or doesn't belong to tenant
- **409 Conflict**: Slug already exists for tenant
- **500 Internal Server Error**: Unexpected server errors

Error responses follow this format:
```json
{
  "error": "Error message description"
}
```

---

## Integration

The sites module is integrated into the main application at `src/index.ts`:

```typescript
import { sites } from './sites';
app.route('/api/sites', sites);
```

All routes are automatically included in the OpenAPI documentation at `/api/doc` and Swagger UI at `/api/docs`.

---

## Related Modules

- **Categories** (`src/catagories/`) - Categories belong to sites
- **Products** (`src/products/`) - Products belong to sites
- **Orders** (`src/orders/`) - Orders belong to sites
- **Images** (`src/images/`) - Images belong to sites
- **Showcases** (`src/showcases/`) - Showcases belong to sites
- **Site Builder** (`src/siteBuilder/`) - Manages site configuration and rendering
- **Tenants** (`src/tenants/`) - Sites belong to tenants

---

## Example Usage

### Create a new site
```bash
curl -X POST http://localhost:8787/api/sites \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "slug": "my-store",
    "title": "My Store",
    "url": "https://mystore.com"
  }'
```

### List all sites
```bash
curl http://localhost:8787/api/sites \
  -H "Authorization: Bearer <token>"
```

### Update a site
```bash
curl -X PUT http://localhost:8787/api/sites/<site-id> \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Updated Store Name"
  }'
```

### Delete a site
```bash
curl -X DELETE http://localhost:8787/api/sites/<site-id> \
  -H "Authorization: Bearer <token>"
```

