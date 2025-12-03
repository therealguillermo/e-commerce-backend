# Showcases Module

## Overview

The Showcases module manages image showcases/galleries for sites. Each site can have exactly one showcase, which contains an ordered array of image IDs that can be displayed as a gallery or featured image collection on the storefront.

## Purpose

Showcases allow site owners to curate and display collections of images associated with their site. This is particularly useful for:
- Creating image galleries
- Featuring product images
- Building visual showcases for marketing purposes
- Displaying site-specific image collections

## Directory Structure

```
src/showcases/
├── routes/
│   └── showcases.ts    # Main route handlers for showcase endpoints
└── README.md           # This file
```

## Database Schema

The showcases are stored in the `showcases` table with the following structure:

```typescript
{
  id: string (UUID, primary key)
  tenantId: string (UUID, foreign key to tenants.id, cascade delete)
  siteId: string (UUID, foreign key to sites.id, cascade delete)
  imageIds: string[] (JSON array of image UUIDs, default: [])
  createdAt: number (Unix timestamp)
  updatedAt: number (Unix timestamp)
}
```

**Constraints:**
- Each site can only have one showcase (enforced by unique index on `site_id`)
- Cascade delete: When a tenant or site is deleted, associated showcases are automatically deleted
- Image IDs must reference valid images that belong to the same tenant and site

## API Endpoints

All endpoints are mounted under `/api/showcases` in the main application.

### 1. GET `/api/showcases` - Get Showcase by Site ID

**Authentication:** Public (no authentication required)

**Query Parameters:**
- `siteId` (required): UUID of the site

**Response:**
- `200 OK`: Returns the showcase object
  ```json
  {
    "showcase": {
      "id": "uuid",
      "tenantId": "uuid",
      "siteId": "uuid",
      "imageIds": ["uuid1", "uuid2", ...],
      "createdAt": 1234567890,
      "updatedAt": 1234567890
    }
  }
  ```
- `400 Bad Request`: Invalid site ID format
- `404 Not Found`: Showcase not found for the given site
- `500 Internal Server Error`: Server error

**Example:**
```bash
GET /api/showcases?siteId=123e4567-e89b-12d3-a456-426614174000
```

### 2. GET `/api/showcases/{id}` - Get Showcase by ID

**Authentication:** Public (no authentication required)

**Path Parameters:**
- `id` (required): UUID of the showcase

**Response:**
- `200 OK`: Returns the showcase object (same format as above)
- `400 Bad Request`: Invalid showcase ID format
- `404 Not Found`: Showcase not found
- `500 Internal Server Error`: Server error

**Example:**
```bash
GET /api/showcases/123e4567-e89b-12d3-a456-426614174000
```

### 3. POST `/api/showcases` - Create Showcase

**Authentication:** Required (Bearer token)

**Request Body:**
```json
{
  "siteId": "uuid",
  "imageIds": ["uuid1", "uuid2"] // Optional, defaults to []
}
```

**Validation:**
- `siteId`: Must be a valid UUID and must belong to the authenticated user's tenant
- `imageIds`: Array of UUIDs (optional, defaults to empty array)
  - All image IDs must exist in the database
  - All images must belong to the same tenant as the authenticated user
  - All images must belong to the same site as specified in `siteId`

**Response:**
- `201 Created`: Returns the created showcase object
- `400 Bad Request`: 
  - Invalid site ID format
  - Site not found or doesn't belong to tenant
  - Invalid image IDs provided
- `401 Unauthorized`: Missing or invalid authentication token
- `409 Conflict`: Showcase already exists for this site
- `500 Internal Server Error`: Server error

**Example:**
```bash
POST /api/showcases
Authorization: Bearer <token>
Content-Type: application/json

{
  "siteId": "123e4567-e89b-12d3-a456-426614174000",
  "imageIds": ["img-uuid-1", "img-uuid-2"]
}
```

### 4. PUT `/api/showcases/{id}` - Update Showcase

**Authentication:** Required (Bearer token)

**Path Parameters:**
- `id` (required): UUID of the showcase to update

**Request Body:**
```json
{
  "imageIds": ["uuid1", "uuid2"] // Optional
}
```

**Validation:**
- Showcase must exist and belong to the authenticated user's tenant
- If `imageIds` is provided:
  - All image IDs must exist in the database
  - All images must belong to the same tenant as the authenticated user
  - All images must belong to the same site as the showcase

**Response:**
- `200 OK`: Returns the updated showcase object
- `400 Bad Request`: 
  - Invalid showcase ID format
  - Invalid image IDs provided
- `401 Unauthorized`: Missing or invalid authentication token
- `404 Not Found`: Showcase not found or doesn't belong to tenant
- `500 Internal Server Error`: Server error

**Example:**
```bash
PUT /api/showcases/123e4567-e89b-12d3-a456-426614174000
Authorization: Bearer <token>
Content-Type: application/json

{
  "imageIds": ["img-uuid-1", "img-uuid-2", "img-uuid-3"]
}
```

### 5. DELETE `/api/showcases/{id}` - Delete Showcase

**Authentication:** Required (Bearer token)

**Path Parameters:**
- `id` (required): UUID of the showcase to delete

**Validation:**
- Showcase must exist and belong to the authenticated user's tenant

**Response:**
- `200 OK`: Returns success message
  ```json
  {
    "message": "Showcase deleted successfully"
  }
  ```
- `400 Bad Request`: Invalid showcase ID format
- `401 Unauthorized`: Missing or invalid authentication token
- `404 Not Found`: Showcase not found or doesn't belong to tenant
- `500 Internal Server Error`: Server error

**Example:**
```bash
DELETE /api/showcases/123e4567-e89b-12d3-a456-426614174000
Authorization: Bearer <token>
```

## Dependencies

### Internal Dependencies

1. **Database (`src/lib/database/db.ts`)**
   - Uses `createDb()` to create database connection
   - Accesses Cloudflare D1 database via environment variables

2. **Database Schema (`src/db/schema.ts`)**
   - Imports `showcases`, `images`, and `sites` table definitions
   - Uses Drizzle ORM for type-safe database queries

3. **Validation Schemas (`src/lib/validation/schemas.ts`)**
   - `CreateShowcaseSchema`: Validates create request body
   - `UpdateShowcaseSchema`: Validates update request body
   - `GetShowcaseQuerySchema`: Validates query parameters
   - `ShowcaseResponseSchema`: Validates response format
   - `ErrorResponseSchema`: Validates error responses

4. **Authentication (`src/auth/helpers/auth-helper.ts`)**
   - Uses `requireAuth()` to authenticate requests
   - Extracts user information including `tenantId` for authorization

5. **Drizzle ORM (`drizzle-orm`)**
   - Uses `eq()` and `and()` for query building
   - Provides type-safe database operations

### External Dependencies

- `@hono/zod-openapi`: OpenAPI route definitions and validation
- `zod`: Schema validation
- `hono`: Web framework

## Business Logic

### One Showcase Per Site

The system enforces that each site can only have one showcase. This is enforced at multiple levels:
1. **Database level**: Unique index on `site_id` column
2. **Application level**: Check for existing showcase before creation (returns 409 Conflict if exists)

### Image Validation

When creating or updating a showcase with image IDs:
1. All image IDs must exist in the `images` table
2. All images must belong to the same tenant as the authenticated user
3. All images must belong to the same site as the showcase
4. Invalid image IDs result in a 400 Bad Request error with details

### Tenant Isolation

All operations enforce tenant isolation:
- Users can only create showcases for sites that belong to their tenant
- Users can only view/update/delete showcases that belong to their tenant
- Image validation ensures images belong to the same tenant

### Timestamps

- `createdAt`: Set when showcase is created (Unix timestamp)
- `updatedAt`: Set when showcase is created and updated on every modification (Unix timestamp)

## Error Handling

The module handles various error scenarios:

1. **Authentication Errors (401)**
   - Missing Authorization header
   - Invalid token format
   - Invalid or expired token

2. **Validation Errors (400)**
   - Invalid UUID formats
   - Site not found or doesn't belong to tenant
   - Invalid image IDs

3. **Not Found Errors (404)**
   - Showcase not found
   - Showcase doesn't belong to tenant

4. **Conflict Errors (409)**
   - Showcase already exists for site

5. **Server Errors (500)**
   - Database connection issues
   - Unexpected errors during processing

## Integration Points

### Site Builder

The showcases are used in the site builder system (`src/siteBuilder/`) as part of the `ShowcaseSection` schema, which allows sites to display showcase sections with:
- Title and subtitle
- Highlighted product IDs
- Background variants (image, solid, gradient)
- Badge text
- Primary button configuration

### Images Module

Showcases reference images managed by the Images module (`src/images/`). The image IDs stored in showcases must correspond to valid image records.

### Sites Module

Showcases are tightly coupled with sites. Each showcase belongs to exactly one site, and showcases are deleted when their associated site is deleted (cascade delete).

## Usage Examples

### Creating a Showcase

```typescript
// Create a showcase with images
const response = await fetch('/api/showcases', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    siteId: 'site-uuid',
    imageIds: ['image-uuid-1', 'image-uuid-2']
  })
});

const { showcase } = await response.json();
```

### Updating Image Collection

```typescript
// Update showcase with new image order
const response = await fetch(`/api/showcases/${showcaseId}`, {
  method: 'PUT',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    imageIds: ['image-uuid-3', 'image-uuid-1', 'image-uuid-2'] // Reordered
  })
});
```

### Fetching Showcase (Public)

```typescript
// Public endpoint - no authentication required
const response = await fetch(`/api/showcases?siteId=${siteId}`);
const { showcase } = await response.json();
console.log(showcase.imageIds); // Array of image UUIDs
```

## Testing Considerations

When testing showcases:

1. **Test tenant isolation**: Ensure users can't access showcases from other tenants
2. **Test one-per-site constraint**: Verify that creating a second showcase for a site fails
3. **Test image validation**: Verify that invalid image IDs are rejected
4. **Test cascade deletes**: Verify showcases are deleted when sites/tenants are deleted
5. **Test public endpoints**: Verify GET endpoints work without authentication
6. **Test authenticated endpoints**: Verify POST/PUT/DELETE require authentication

## Future Enhancements

Potential improvements:
- Support for showcase metadata (title, description, etc.)
- Image ordering/positioning within showcases
- Showcase templates or presets
- Bulk image operations
- Showcase visibility/publication status
- Image thumbnails or preview generation

