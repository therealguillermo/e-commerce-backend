# Tenants Module (`src/tenants`)

This directory contains the tenant management system for the Shop Edge multi-tenant e-commerce platform. It provides endpoints for tenant registration, tenant information management, user management within tenants, and tenant-specific settings (tax and payment configurations).

## Overview

The tenants module is the foundation of the multi-tenant architecture. It handles:
- **Tenant Registration**: Creating new tenants with an owner user account
- **Tenant Management**: Retrieving and updating tenant information
- **User Management**: Managing users within a tenant (list, create)
- **Tenant Settings**: Configuring tax and payment settings per tenant

All endpoints enforce strict tenant isolation - users can only access and modify data belonging to their own tenant.

## Directory Structure

```
src/tenants/
├── index.ts                    # Module exports (exports tenants route)
├── routes/
│   ├── tenants.ts             # Main tenant CRUD and user management endpoints
│   └── tenant-settings.ts     # Tax and payment settings endpoints
└── README.md                   # This file
```

## Files

### `index.ts`
Exports the main tenants route handler for mounting in the application.

**Exports:**
- `tenants` - OpenAPIHono app instance with tenant management routes

### `routes/tenants.ts`
Contains the core tenant management endpoints:
- Tenant registration (public)
- Get tenant information
- Update tenant information
- List tenant users
- Create tenant users

### `routes/tenant-settings.ts`
Contains tenant-specific configuration endpoints:
- Tax settings (get/update)
- Payment settings (get/update)

## API Endpoints

### Base Path
All tenant routes are mounted at `/api/tenants` in the main application.

### Tenant Management Endpoints (`routes/tenants.ts`)

#### 1. Register New Tenant
**POST** `/api/tenants/register`

**Description:** Register a new tenant with an owner user account. This is a public endpoint (no authentication required).

**Request Body:**
```json
{
  "tenantName": "string (1-255 chars, required)",
  "email": "string (valid email, required)",
  "password": "string (min 8 chars, must contain uppercase, lowercase, number, special char, required)"
}
```

**Success Response (201):**
```json
{
  "accessToken": "string (JWT)",
  "refreshToken": "string (JWT)",
  "user": {
    "id": "uuid",
    "tenantId": "uuid",
    "email": "string (normalized to lowercase)",
    "role": "owner",
    "createdAt": 1234567890
  },
  "tenant": {
    "id": "uuid",
    "name": "string",
    "createdAt": 1234567890
  }
}
```

**Error Responses:**
- `409` - Email already registered
- `429` - Too many registration attempts (rate limited)
  ```json
  {
    "error": "string",
    "retryAfter": 900
  }
  ```
- `500` - Internal server error

**Features:**
- Rate limiting: 15-minute cooldown per email address
- Email normalization: Converts email to lowercase
- Password hashing: Uses bcrypt
- Automatic token generation: Returns access and refresh tokens
- Tenant isolation: Creates tenant and owner user atomically

---

#### 2. Get Tenant Information
**GET** `/api/tenants/{tenantId}`

**Description:** Retrieve tenant information by ID. Requires authentication.

**Authentication:** Required (Bearer token)

**Path Parameters:**
- `tenantId` (uuid, required) - Tenant ID

**Success Response (200):**
```json
{
  "tenant": {
    "id": "uuid",
    "name": "string",
    "createdAt": 1234567890
  }
}
```

**Error Responses:**
- `403` - Access denied (user's tenantId doesn't match requested tenantId)
- `404` - Tenant not found
- `500` - Internal server error

**Authorization:**
- User must belong to the requested tenant (`user.tenantId === tenantId`)

---

#### 3. Update Tenant Information
**PUT** `/api/tenants/{tenantId}`

**Description:** Update tenant name. Requires owner role.

**Authentication:** Required (Bearer token)

**Authorization:** Requires `owner` role

**Path Parameters:**
- `tenantId` (uuid, required) - Tenant ID

**Request Body:**
```json
{
  "name": "string (1-255 chars, required)"
}
```

**Success Response (200):**
```json
{
  "tenant": {
    "id": "uuid",
    "name": "string (updated)",
    "createdAt": 1234567890
  }
}
```

**Error Responses:**
- `403` - Access denied (not owner or wrong tenant)
- `500` - Internal server error

**Authorization:**
- User must be `owner` role
- User must belong to the requested tenant

---

#### 4. Get Tenant Users
**GET** `/api/tenants/{tenantId}/users`

**Description:** List all users for a tenant. Requires admin or owner role.

**Authentication:** Required (Bearer token)

**Authorization:** Requires `owner` or `admin` role

**Path Parameters:**
- `tenantId` (uuid, required) - Tenant ID

**Success Response (200):**
```json
{
  "users": [
    {
      "id": "uuid",
      "email": "string",
      "role": "owner" | "admin" | "staff",
      "createdAt": 1234567890
    }
  ]
}
```

**Error Responses:**
- `403` - Access denied (insufficient permissions or wrong tenant)
- `500` - Internal server error

**Authorization:**
- User must be `owner` or `admin` role
- User must belong to the requested tenant

---

#### 5. Create Tenant User
**POST** `/api/tenants/{tenantId}/users`

**Description:** Create a new user in a tenant. Requires admin or owner role.

**Authentication:** Required (Bearer token)

**Authorization:** Requires `owner` or `admin` role

**Path Parameters:**
- `tenantId` (uuid, required) - Tenant ID

**Request Body:**
```json
{
  "email": "string (valid email, required)",
  "password": "string (min 8 chars, must contain uppercase, lowercase, number, special char, required)",
  "role": "owner" | "admin" | "staff" (default: "staff")
}
```

**Success Response (201):**
```json
{
  "user": {
    "id": "uuid",
    "tenantId": "uuid",
    "email": "string (normalized to lowercase)",
    "role": "owner" | "admin" | "staff",
    "createdAt": 1234567890
  }
}
```

**Error Responses:**
- `409` - Email already exists in this tenant
- `403` - Access denied (insufficient permissions or wrong tenant)
- `500` - Internal server error

**Authorization:**
- User must be `owner` or `admin` role
- User must belong to the requested tenant
- Email uniqueness is enforced per tenant (same email can exist in different tenants)

---

### Tenant Settings Endpoints (`routes/tenant-settings.ts`)

**Base Path:** `/api/tenants/{tenantId}`

**Authentication:** All endpoints require authentication (Bearer token)

**Authorization:** All endpoints require `owner` or `admin` role

#### 6. Get Tax Settings
**GET** `/api/tenants/{tenantId}/tax-settings`

**Description:** Retrieve tax settings for a tenant.

**Path Parameters:**
- `tenantId` (uuid, required) - Tenant ID

**Success Response (200):**
```json
{
  "settings": {
    "id": "uuid",
    "tenantId": "uuid",
    "enabledStates": ["CA", "NY", "TX"], // Array of 2-letter state codes
    "taxCalculationMethod": "manual" | "stripe_tax",
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

**Error Responses:**
- `403` - Access denied (insufficient permissions or wrong tenant)
- `404` - Tax settings not found
- `500` - Internal server error

---

#### 7. Update Tax Settings
**PUT** `/api/tenants/{tenantId}/tax-settings`

**Description:** Update tax settings for a tenant. Creates settings if they don't exist.

**Path Parameters:**
- `tenantId` (uuid, required) - Tenant ID

**Request Body:**
```json
{
  "enabledStates": ["CA", "NY"], // Optional: Array of 2-letter state codes
  "taxCalculationMethod": "manual" | "stripe_tax" // Optional
}
```

**Success Response (200):**
```json
{
  "settings": {
    "id": "uuid",
    "tenantId": "uuid",
    "enabledStates": ["CA", "NY"],
    "taxCalculationMethod": "stripe_tax",
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

**Error Responses:**
- `403` - Access denied (insufficient permissions or wrong tenant)
- `500` - Internal server error

**Behavior:**
- If settings don't exist, they are created
- Default tax method: `stripe_tax` if Stripe is configured, otherwise `manual`
- Partial updates are supported (only provided fields are updated)

---

#### 8. Get Payment Settings
**GET** `/api/tenants/{tenantId}/payment-settings`

**Description:** Retrieve payment settings for a tenant.

**Path Parameters:**
- `tenantId` (uuid, required) - Tenant ID

**Success Response (200):**
```json
{
  "settings": {
    "id": "uuid",
    "tenantId": "uuid",
    "stripeFeeHandling": "tenant_absorbs" | "customer_pays",
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

**Error Responses:**
- `403` - Access denied (insufficient permissions or wrong tenant)
- `404` - Payment settings not found
- `500` - Internal server error

---

#### 9. Update Payment Settings
**PUT** `/api/tenants/{tenantId}/payment-settings`

**Description:** Update payment settings for a tenant. Creates settings if they don't exist.

**Path Parameters:**
- `tenantId` (uuid, required) - Tenant ID

**Request Body:**
```json
{
  "stripeFeeHandling": "tenant_absorbs" | "customer_pays" (required)
}
```

**Success Response (200):**
```json
{
  "settings": {
    "id": "uuid",
    "tenantId": "uuid",
    "stripeFeeHandling": "customer_pays",
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

**Error Responses:**
- `403` - Access denied (insufficient permissions or wrong tenant)
- `500` - Internal server error

**Behavior:**
- If settings don't exist, they are created
- `stripeFeeHandling` determines who pays Stripe processing fees:
  - `tenant_absorbs`: Fees are deducted from tenant's payout
  - `customer_pays`: Fees are added to customer's charge

---

## Dependencies

### Database Tables
This module interacts with the following database tables (defined in `src/db/schema.ts`):

1. **`tenants`**
   - Fields: `id` (uuid), `name` (text), `createdAt` (unix timestamp)
   - Primary key: `id`
   - Referenced by: `users`, `tenantTaxSettings`, `tenantPaymentSettings`, and all other tenant-scoped tables

2. **`users`**
   - Fields: `id` (uuid), `tenantId` (fk), `email` (text), `passwordHash` (text), `role` (owner|admin|staff), `createdAt` (unix timestamp)
   - Unique constraint: `(tenantId, email)`
   - Foreign key: `tenantId` → `tenants.id` (CASCADE delete)

3. **`tenantTaxSettings`**
   - Fields: `id` (uuid), `tenantId` (fk), `enabledStates` (json array), `taxCalculationMethod` (manual|stripe_tax), `createdAt`, `updatedAt`
   - Unique constraint: `tenantId` (one per tenant)
   - Foreign key: `tenantId` → `tenants.id` (CASCADE delete)

4. **`tenantPaymentSettings`**
   - Fields: `id` (uuid), `tenantId` (fk), `stripeFeeHandling` (tenant_absorbs|customer_pays), `createdAt`, `updatedAt`
   - Unique constraint: `tenantId` (one per tenant)
   - Foreign key: `tenantId` → `tenants.id` (CASCADE delete)

### Validation Schemas
Uses schemas from `src/lib/validation/schemas.ts`:

- `RegisterSchema` - Tenant registration input
- `TenantSchema` - Tenant output format
- `CreateTenantSchema` - Tenant update input
- `UserSchema` - User output format
- `CreateUserSchema` - User creation input
- `AuthResponseSchema` - Registration response format
- `TenantParamsSchema` - Tenant ID path parameter
- `TenantTaxSettingsSchema` - Tax settings format
- `UpdateTenantTaxSettingsSchema` - Tax settings update input
- `TenantTaxSettingsResponseSchema` - Tax settings response
- `TenantPaymentSettingsSchema` - Payment settings format
- `UpdateTenantPaymentSettingsSchema` - Payment settings update input
- `TenantPaymentSettingsResponseSchema` - Payment settings response

### Authentication & Authorization
Uses middleware from `src/auth/middleware/auth.ts`:

- `authMiddleware` - Validates JWT tokens and extracts user context
- `requireRole(['owner', 'admin'])` - Enforces role-based access control

Uses utilities from `src/auth/utils/auth.ts`:

- `hashPassword()` - Bcrypt password hashing
- `generateAccessToken()` - JWT access token generation
- `generateRefreshToken()` - JWT refresh token generation
- `normalizeEmail()` - Email normalization (lowercase)
- `checkAuthRateLimit()` - Rate limiting check
- `recordAuthAttempt()` - Rate limiting record keeping

### Database Access
Uses `createDb()` from `src/lib/database/db.ts` to create database connections.

### ORM
Uses Drizzle ORM (`drizzle-orm`) for database queries:
- `eq()` - Equality conditions
- `and()` - AND conditions

## Security & Authorization

### Tenant Isolation
All endpoints enforce strict tenant isolation:
- Users can only access/modify data belonging to their own tenant
- Tenant ID from JWT token (`user.tenantId`) must match requested `tenantId`
- Cross-tenant access attempts return `403 Forbidden`

### Role-Based Access Control
- **Public**: Tenant registration (no auth required)
- **Authenticated**: Get tenant info (any authenticated user in tenant)
- **Owner Only**: Update tenant info
- **Owner/Admin**: List users, create users, manage settings

### Rate Limiting
- Registration endpoint has rate limiting (15-minute cooldown per email)
- Uses in-memory rate limiting (check `src/auth/utils/auth.ts`)

### Password Security
- Minimum 8 characters
- Must contain: uppercase, lowercase, number, special character
- Passwords are hashed using bcrypt before storage
- Passwords are never returned in API responses

### Email Normalization
- All emails are normalized to lowercase before storage/validation
- Prevents duplicate accounts with different case variations

## Integration Points

### Main Application (`src/index.ts`)
The tenants module is mounted at:
```typescript
app.route('/api/tenants', tenants);
app.route('/api', tenantSettings);
```

### Other Modules
This module is foundational - other modules depend on tenant isolation:
- **Products**: Filtered by `tenantId`
- **Orders**: Scoped to tenant
- **Payments**: Uses tenant settings for tax/payment configuration
- **Sites**: Each site belongs to a tenant
- **Inventory**: Tenant-scoped inventory management

## Error Handling

All endpoints follow consistent error response patterns:
- `403 Forbidden`: Authorization failure (wrong tenant or insufficient role)
- `404 Not Found`: Resource doesn't exist
- `409 Conflict`: Resource already exists (duplicate email)
- `429 Too Many Requests`: Rate limit exceeded
- `500 Internal Server Error`: Unexpected server error

Error responses include:
```json
{
  "error": "Human-readable error message"
}
```

## Environment Variables

The module may use:
- `STRIPE_SECRET_KEY` - Used to determine default tax calculation method (if present, defaults to `stripe_tax`)

## Notes

- Tenant IDs are UUIDs (v4) generated using `crypto.randomUUID()`
- Timestamps are Unix epoch seconds (integers)
- Email addresses are case-insensitive (normalized to lowercase)
- Tenant deletion cascades to all related data (users, settings, sites, products, orders, etc.)
- Settings endpoints support upsert behavior (create if not exists, update if exists)

