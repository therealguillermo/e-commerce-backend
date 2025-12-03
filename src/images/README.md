# Images Module

The Images module provides a complete image management system for the e-commerce platform. It handles image upload, storage, retrieval, and deletion with tenant isolation and reference tracking to prevent orphaned images.

## Overview

This module manages images stored in Cloudflare R2 storage with metadata tracked in the SQLite database. Images are organized by tenant and site, and the system prevents deletion of images that are still referenced by products or site settings.

## Architecture

- **Storage**: Images are stored in Cloudflare R2 bucket (accessed via `env.ASSETS`)
- **Metadata**: Image metadata is stored in the `images` table in SQLite
- **Tenant Isolation**: All operations are scoped to tenants, ensuring data isolation
- **Reference Tracking**: Images can be referenced by products (mainImageId), site settings (logoImageId), and product_images table

## Endpoints

### `GET /api/images/raw/{id}` (Public)

Streams the raw image bytes from R2 storage. This is a public endpoint that does not require authentication, designed for displaying images in storefronts.

**Path Parameters:**
- `id` (UUID): The image ID

**Response:**
- `200`: Raw image bytes with appropriate Content-Type header
- `404`: Image not found or image data not found in R2
- `500`: Internal server error

**Headers Set:**
- `Content-Type`: From image metadata (e.g., `image/jpeg`, `image/png`)
- `Cache-Control`: `public, max-age=31536000, immutable`
- `Access-Control-Allow-Origin`: `*` (CORS enabled for cross-origin display)
- `Access-Control-Allow-Methods`: `GET, OPTIONS`

**Example:**
```bash
GET /api/images/raw/123e4567-e89b-12d3-a456-426614174000
```

---

### `POST /api/images` (Authenticated)

Uploads an image file to R2 storage and creates metadata in the database.

**Authentication:** Required (Bearer token)

**Content-Type:** `multipart/form-data`

**Query Parameters:**
- `tenantId` (UUID, required): The tenant ID (must match authenticated user's tenant)
- `siteId` (UUID, required): The site ID
- `name` (string, optional): Custom filename (defaults to uploaded file name)

**Request Body:**
- Form field `file`: The image file to upload

**Response:**
- `201`: Image uploaded successfully
  ```json
  {
    "image": {
      "id": "uuid",
      "tenantId": "uuid",
      "siteId": "uuid",
      "r2Key": "tenantId/siteId/id/filename",
      "name": "filename.jpg",
      "contentType": "image/jpeg",
      "sizeBytes": 12345,
      "createdAt": 1234567890
    }
  }
  ```
- `400`: Bad request (missing file, invalid content type, etc.)
- `401`: Unauthorized (missing or invalid auth token)
- `403`: Forbidden (tenant access denied)
- `500`: Internal server error

**Example:**
```bash
POST /api/images?tenantId=123e4567-e89b-12d3-a456-426614174000&siteId=123e4567-e89b-12d3-a456-426614174001
Content-Type: multipart/form-data
Authorization: Bearer <token>

file: <binary image data>
```

**R2 Key Format:**
Images are stored in R2 with the key format: `{tenantId}/{siteId}/{imageId}/{filename}`

---

### `GET /api/images` (Authenticated)

Lists images for a tenant, optionally filtered by site.

**Authentication:** Required (Bearer token)

**Query Parameters:**
- `tenantId` (UUID, required): The tenant ID (must match authenticated user's tenant)
- `siteId` (UUID, optional): Filter by site ID
- `limit` (number, optional): Maximum number of results (default: 50)
- `offset` (number, optional): Pagination offset (default: 0)

**Response:**
- `200`: List of images
  ```json
  {
    "images": [
      {
        "id": "uuid",
        "tenantId": "uuid",
        "siteId": "uuid",
        "r2Key": "tenantId/siteId/id/filename",
        "name": "filename.jpg",
        "contentType": "image/jpeg",
        "sizeBytes": 12345,
        "createdAt": 1234567890
      }
    ]
  }
  ```
- `400`: Bad request (invalid query parameters)
- `401`: Unauthorized (missing or invalid auth token)
- `403`: Forbidden (tenant access denied)
- `500`: Internal server error

**Example:**
```bash
GET /api/images?tenantId=123e4567-e89b-12d3-a456-426614174000&siteId=123e4567-e89b-12d3-a456-426614174001&limit=20&offset=0
Authorization: Bearer <token>
```

---

### `DELETE /api/images/{id}` (Authenticated)

Deletes an image if it is not referenced by any product or site logo. This endpoint performs safety checks before deletion.

**Authentication:** Required (Bearer token)

**Path Parameters:**
- `id` (UUID): The image ID to delete

**Response:**
- `200`: Deletion result
  ```json
  {
    "message": "Image deleted successfully",
    "deleted": true
  }
  ```
  or
  ```json
  {
    "message": "Image was already deleted or deletion failed",
    "deleted": false
  }
  ```
- `400`: Image is still in use (referenced by product or site logo)
- `401`: Unauthorized (missing or invalid auth token)
- `403`: Forbidden (tenant access denied or image doesn't belong to tenant)
- `404`: Image not found
- `500`: Internal server error

**Safety Checks:**
Before deletion, the system checks if the image is referenced by:
1. Products (`products.mainImageId`)
2. Site settings (`site_settings.logoImageId`)
3. Product images table (`product_images.imageId`)

If any reference exists, deletion is prevented with a 400 error.

**Example:**
```bash
DELETE /api/images/123e4567-e89b-12d3-a456-426614174000
Authorization: Bearer <token>
```

---

## Database Schema

The `images` table structure:

```typescript
{
  id: string (UUID, primary key)
  tenantId: string (UUID, foreign key to tenants.id)
  siteId: string (UUID, foreign key to sites.id)
  r2Key: string (unique key in R2 bucket)
  name: string (original filename)
  contentType: string (MIME type, e.g., "image/jpeg")
  sizeBytes: number (file size in bytes)
  createdAt: number (Unix timestamp)
}
```

**Unique Constraint:** `(tenantId, siteId, r2Key)` - ensures no duplicate keys per tenant/site

**Cascade Behavior:** When a tenant or site is deleted, associated images are cascade deleted from the database (R2 cleanup handled separately).

---

## Image References

Images can be referenced in the following places:

1. **Products** (`products.mainImageId`): Main product image
2. **Site Settings** (`site_settings.logoImageId`): Site logo
3. **Product Images** (`product_images.imageId`): Additional product images

The deletion endpoint checks all these references before allowing deletion to prevent broken references.

---

## Dependencies

### Internal Dependencies

- **`src/lib/database/db.ts`**: Database connection factory (`createDb`)
- **`src/db/schema.ts`**: Database schema definitions (`images` table)
- **`src/lib/validation/schemas.ts`**: Validation schemas:
  - `ImageSchema`
  - `ImageResponseSchema`
  - `ImagesResponseSchema`
  - `UploadImageQuerySchema`
  - `RawImageParamsSchema`
  - `ErrorResponseSchema`
- **`src/auth/helpers/auth-helper.ts`**: Authentication helper (`requireAuth`)
- **`src/lib/images/image-cleanup.ts`**: Image cleanup utilities:
  - `isImageReferenced()`: Checks if image is referenced anywhere
  - `cleanupImageIfUnused()`: Safely deletes image if not referenced

### External Dependencies

- **`@hono/zod-openapi`**: OpenAPI route definitions
- **`zod`**: Schema validation
- **`drizzle-orm`**: Database query builder

### Environment Variables

- **`ASSETS`**: Cloudflare R2 bucket binding (required for image storage)

---

## Authentication & Authorization

- **Public Endpoint**: `GET /raw/{id}` - No authentication required
- **Authenticated Endpoints**: All other endpoints require Bearer token authentication
- **Tenant Isolation**: All operations verify that the `tenantId` matches the authenticated user's tenant
- **Authorization Flow**:
  1. Extract Bearer token from `Authorization` header
  2. Verify token using `requireAuth()`
  3. Validate tenant access (user's `tenantId` must match request `tenantId`)
  4. Proceed with operation

---

## Error Handling

All endpoints return consistent error responses:

```json
{
  "error": "Error message description"
}
```

Common error scenarios:
- **401 Unauthorized**: Missing or invalid authentication token
- **403 Forbidden**: Tenant access denied (user trying to access another tenant's images)
- **404 Not Found**: Image ID doesn't exist in database or R2
- **400 Bad Request**: Invalid request format, missing required fields, or image still in use
- **500 Internal Server Error**: Unexpected server errors (logged to console)

---

## Image Cleanup

The module includes intelligent image cleanup functionality:

1. **Reference Checking**: Before deletion, checks all possible image references
2. **Safe Deletion**: Only deletes images that are truly unused
3. **R2 Cleanup**: Removes image from R2 storage when database record is deleted
4. **Cascade Handling**: When products are deleted, associated images are checked for cleanup

The cleanup functions are located in `src/lib/images/image-cleanup.ts` and can be used by other modules (e.g., when products are deleted).

---

## Usage Examples

### Upload an Image

```typescript
const formData = new FormData();
formData.append('file', imageFile);

const response = await fetch(
  `/api/images?tenantId=${tenantId}&siteId=${siteId}`,
  {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`
    },
    body: formData
  }
);

const { image } = await response.json();
```

### Display an Image (Public)

```html
<img src="/api/images/raw/123e4567-e89b-12d3-a456-426614174000" alt="Product image" />
```

### List Images

```typescript
const response = await fetch(
  `/api/images?tenantId=${tenantId}&siteId=${siteId}&limit=20`,
  {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  }
);

const { images } = await response.json();
```

### Delete an Image

```typescript
const response = await fetch(
  `/api/images/${imageId}`,
  {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`
    }
  }
);

const { message, deleted } = await response.json();
```

---

## Integration Points

### Used By

- **Products Module**: References images via `mainImageId` and `product_images` table
- **Site Builder**: Uses images for site logos and product displays
- **Showcases Module**: Uses image IDs in showcase configurations

### Uses

- **Database**: Stores image metadata
- **R2 Storage**: Stores actual image files
- **Auth System**: Validates user authentication and tenant access
- **Validation System**: Validates request parameters and responses

---

## File Structure

```
src/images/
├── index.ts              # Module exports
├── routes/
│   └── images.ts        # Route handlers and OpenAPI definitions
└── README.md            # This file
```

---

## Notes

- Images are stored with long-term caching headers (1 year) for optimal performance
- CORS headers are set on the public raw image endpoint to allow cross-origin display
- The system prevents deletion of images that are still in use to maintain data integrity
- R2 keys follow a hierarchical structure: `{tenantId}/{siteId}/{imageId}/{filename}`
- All timestamps are stored as Unix timestamps (seconds since epoch)

