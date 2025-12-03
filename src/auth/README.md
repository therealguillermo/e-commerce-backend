# Authentication Module (`src/auth`)

## Overview

The `auth` directory provides a comprehensive authentication and authorization system for the Shop Edge multi-tenant e-commerce API. It handles user authentication, JWT token generation and validation, password management, rate limiting, and provides middleware and helper functions for protecting routes throughout the application.

## Directory Structure

```
src/auth/
├── index.ts              # Module exports
├── routes/
│   └── auth.ts          # Authentication API endpoints
├── middleware/
│   └── auth.ts          # Authentication middleware functions
├── utils/
│   └── auth.ts          # Core authentication utilities (JWT, password hashing)
├── helpers/
│   ├── auth-helper.ts   # Helper functions for route handlers
│   └── README.md        # Detailed documentation for helpers
└── README.md            # This file
```

## API Endpoints

All endpoints are mounted at `/api/auth` in the main application.

### 1. POST `/api/auth/login`

Authenticate a user and receive access and refresh tokens.

**Authentication**: Not required

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "SecurePass123!"
}
```

**Request Schema**: `LoginSchema`
- `email`: string (valid email format)
- `password`: string (minimum 1 character)

**Success Response (200):**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "uuid",
    "tenantId": "uuid",
    "email": "user@example.com",
    "role": "owner",
    "createdAt": 1705312200
  },
  "tenant": {
    "id": "uuid",
    "name": "Company Name",
    "createdAt": 1705312200
  }
}
```

**Error Responses:**
- `401`: Invalid credentials
  ```json
  { "error": "Invalid credentials" }
  ```
- `429`: Too many login attempts (rate limited)
  ```json
  {
    "error": "Too many login attempts. Please try again later.",
    "retryAfter": 900
  }
  ```
- `500`: Internal server error
  ```json
  { "error": "Internal server error" }
  ```

**Behavior:**
- Email is normalized (lowercased and trimmed) before lookup
- Rate limiting: Maximum 5 attempts per email within 15 minutes
- Password verification uses SHA-256 with salt
- Successful login clears rate limit attempts
- Failed attempts are recorded for rate limiting
- User lookup is performed across all tenants (email uniqueness is per tenant)

---

### 2. POST `/api/auth/refresh`

Refresh an access token using a valid refresh token.

**Authentication**: Not required

**Request Body:**
```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Request Schema**: `RefreshTokenSchema`
- `refreshToken`: string (minimum 1 character)

**Success Response (200):**
```json
{
  "accessToken": "new_access_token",
  "refreshToken": "new_refresh_token",
  "user": {
    "id": "uuid",
    "tenantId": "uuid",
    "email": "user@example.com",
    "role": "owner",
    "createdAt": 1705312200
  },
  "tenant": {
    "id": "uuid",
    "name": "Company Name",
    "createdAt": 1705312200
  }
}
```

**Error Responses:**
- `401`: Invalid or expired refresh token
  ```json
  { "error": "Invalid or expired refresh token" }
  ```
- `404`: User or tenant not found
  ```json
  { "error": "User not found" }
  ```
- `500`: Internal server error

**Behavior:**
- Verifies refresh token signature and expiration
- Fetches fresh user and tenant data from database
- Generates new access and refresh tokens
- Both tokens are rotated for security

---

### 3. POST `/api/auth/logout`

Logout endpoint (client-side token invalidation).

**Authentication**: Required (Bearer token)

**Request Headers:**
```
Authorization: Bearer <access_token>
```

**Success Response (200):**
```json
{
  "message": "Logged out successfully"
}
```

**Error Responses:**
- `401`: Missing or invalid authorization header
  ```json
  { "error": "Authorization header missing or invalid" }
  ```
- `401`: Invalid or expired token
  ```json
  { "error": "Invalid or expired token" }
  ```
- `500`: Internal server error

**Behavior:**
- Validates the access token
- Returns success message (client should discard tokens)
- Note: Token blacklisting is not implemented (stateless JWT approach)

---

### 4. GET `/api/auth/me`

Get the current authenticated user's profile information.

**Authentication**: Required (Bearer token)

**Request Headers:**
```
Authorization: Bearer <access_token>
```

**Success Response (200):**
```json
{
  "user": {
    "id": "uuid",
    "tenantId": "uuid",
    "email": "user@example.com",
    "role": "owner",
    "createdAt": 1705312200
  },
  "tenant": {
    "id": "uuid",
    "name": "Company Name",
    "createdAt": 1705312200
  }
}
```

**Error Responses:**
- `401`: Missing or invalid authorization header
- `401`: Invalid or expired token
- `404`: User or tenant not found
- `500`: Internal server error

**Behavior:**
- Validates access token
- Fetches fresh user and tenant data from database
- Returns complete user profile with tenant information

---

### 5. POST `/api/auth/change-password`

Change the authenticated user's password.

**Authentication**: Required (Bearer token)

**Request Headers:**
```
Authorization: Bearer <access_token>
```

**Request Body:**
```json
{
  "currentPassword": "OldPass123!",
  "newPassword": "NewSecurePass456!"
}
```

**Request Schema:**
- `currentPassword`: string (minimum 1 character)
- `newPassword`: string (minimum 8 characters, must contain uppercase, lowercase, number, and special character)

**Password Requirements:**
- Minimum 8 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number
- At least one special character (@$!%*?&)

**Success Response (200):**
```json
{
  "message": "Password changed successfully"
}
```

**Error Responses:**
- `401`: Missing or invalid authorization header
- `401`: Invalid or expired token
- `401`: Current password is incorrect
  ```json
  { "error": "Current password is incorrect" }
  ```
- `404`: User not found
- `500`: Internal server error

**Behavior:**
- Validates access token
- Verifies current password
- Validates new password strength
- Hashes and updates password in database

---

## Core Utilities (`utils/auth.ts`)

### Password Management

#### `hashPassword(password: string): Promise<string>`
Hashes a password using SHA-256 with a random salt. Returns a string in format `salt:hash`.

**Implementation:**
- Generates 16-byte random salt
- Combines password and salt
- Hashes using SHA-256
- Returns hex-encoded `salt:hash` string

#### `verifyPassword(password: string, storedHash: string): Promise<boolean>`
Verifies a password against a stored hash.

**Implementation:**
- Extracts salt and hash from stored format
- Recomputes hash with provided password
- Compares computed hash with stored hash

### JWT Token Management

#### `generateAccessToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): Promise<string>`
Generates a JWT access token.

**Configuration:**
- Algorithm: HS256
- Expiration: 15 minutes
- Secret: `JWT_SECRET` environment variable

**Token Payload:**
```typescript
{
  userId: string;      // UUID
  tenantId: string;    // UUID
  email: string;       // Email address
  role: string;        // 'owner' | 'admin' | 'staff'
  iat: number;         // Issued at (timestamp)
  exp: number;         // Expiration (timestamp)
}
```

#### `generateRefreshToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): Promise<string>`
Generates a JWT refresh token.

**Configuration:**
- Algorithm: HS256
- Expiration: 7 days
- Secret: `JWT_REFRESH_SECRET` environment variable

#### `verifyAccessToken(token: string): Promise<JWTPayload | null>`
Verifies and decodes an access token. Returns `null` if invalid or expired.

#### `verifyRefreshToken(token: string): Promise<JWTPayload | null>`
Verifies and decodes a refresh token. Returns `null` if invalid or expired.

### Rate Limiting

#### `checkAuthRateLimit(identifier: string): { allowed: boolean; remainingAttempts: number }`
Checks if authentication attempts are within rate limits.

**Configuration:**
- Maximum attempts: 5
- Lockout duration: 15 minutes
- Resets after lockout period expires

#### `recordAuthAttempt(identifier: string, success: boolean): void`
Records an authentication attempt. Clears attempts on success.

### Email Utilities

#### `normalizeEmail(email: string): string`
Normalizes an email address (lowercase and trim).

#### `isValidEmail(email: string): boolean`
Validates email format using regex.

### Password Validation

#### `validatePasswordStrength(password: string): { isValid: boolean; errors: string[] }`
Validates password strength and returns validation errors.

**Checks:**
- Minimum length (8 characters)
- Contains lowercase letter
- Contains uppercase letter
- Contains number
- Contains special character
- No more than 2 consecutive identical characters
- No common keyboard patterns (123, abc, qwe, etc.)

---

## Middleware (`middleware/auth.ts`)

### `authMiddleware`

Validates JWT tokens and adds user information to Hono context.

**Usage:**
```typescript
app.use('/protected/*', authMiddleware);
```

**Behavior:**
- Extracts Bearer token from Authorization header
- Verifies token using `verifyAccessToken`
- Sets `user` in context with JWT payload
- Returns 401 if token is missing or invalid

**Context Variables:**
- `c.get('user')`: JWTPayload object

### `requireRole(allowedRoles: string[])`

Role-based authorization middleware factory.

**Usage:**
```typescript
app.use('/admin/*', authMiddleware, requireRole(['admin', 'owner']));
```

**Behavior:**
- Requires `user` to be set in context (must use after `authMiddleware`)
- Checks if user's role is in `allowedRoles` array
- Returns 403 if user doesn't have required role

### `requireTenantAccess`

Validates that user can only access their own tenant's resources.

**Usage:**
```typescript
app.use('/tenant/:tenantId/*', authMiddleware, requireTenantAccess);
```

**Behavior:**
- Checks `tenantId` from URL params or query string
- Compares with user's `tenantId` from token
- Returns 403 if tenant IDs don't match

### `validateTenantOwnership`

Validates tenant ownership for POST/PUT/PATCH requests.

**Usage:**
```typescript
app.use('/api/*', authMiddleware, validateTenantOwnership);
```

**Behavior:**
- Checks `tenantId` in request body
- Ensures it matches user's `tenantId`
- Returns 403 if attempting to create/modify other tenant's resources

### `enforceTenantIsolation`

Sets user's tenantId in context for route handlers to use.

**Usage:**
```typescript
app.use('/api/*', authMiddleware, enforceTenantIsolation);
```

**Behavior:**
- Sets `userTenantId` in context
- Route handlers can access via `c.get('userTenantId')`

### `optionalAuth`

Optional authentication middleware (doesn't fail if no token).

**Usage:**
```typescript
app.use('/public/*', optionalAuth);
```

**Behavior:**
- Attempts to authenticate if token is present
- Sets `user` in context if token is valid
- Continues without authentication if token is missing or invalid

### `authRateLimit`

Rate limiting middleware for authentication endpoints (placeholder).

**Note:** Currently relies on utility functions in `utils/auth.ts` for rate limiting.

---

## Helpers (`helpers/auth-helper.ts`)

See `helpers/README.md` for detailed documentation.

### Quick Reference

- **`requireAuth(c: Context): Promise<AuthUser>`**: Throws error if not authenticated
- **`withAuth(handler): Function`**: Wraps handler with authentication
- **`requireRole(allowedRoles: string[])`**: Returns function to check role
- **`requireTenantAccess(tenantId: string)`**: Returns function to check tenant access

---

## Dependencies

### Internal Dependencies

- **`../../lib/database/db`**: Database connection (`createDb`)
- **`../../db/schema`**: Database schemas (`users`, `tenants`)
- **`../../lib/validation/schemas`**: Zod schemas (`LoginSchema`, `RefreshTokenSchema`, `AuthResponseSchema`, `JWTPayload`)

### External Dependencies

- **`@hono/zod-openapi`**: OpenAPI route definitions (`OpenAPIHono`, `createRoute`)
- **`hono`**: Web framework (`Context`, `Next`)
- **`jose`**: JWT library (`SignJWT`, `jwtVerify`)
- **`zod`**: Schema validation
- **`drizzle-orm`**: ORM (`eq`)

### Environment Variables

- **`JWT_SECRET`**: Secret key for access token signing (default: development key)
- **`JWT_REFRESH_SECRET`**: Secret key for refresh token signing (default: development key)

**⚠️ Important:** Change default JWT secrets in production!

---

## Security Features

### 1. Password Security
- SHA-256 hashing with random salt per password
- Salt stored with hash (`salt:hash` format)
- Password strength validation

### 2. Token Security
- Separate secrets for access and refresh tokens
- Short-lived access tokens (15 minutes)
- Longer-lived refresh tokens (7 days)
- Token rotation on refresh

### 3. Rate Limiting
- 5 failed attempts maximum per email
- 15-minute lockout period
- Automatic reset on successful login

### 4. Tenant Isolation
- All users belong to a tenant
- Middleware enforces tenant boundaries
- Users cannot access other tenants' data

### 5. Email Normalization
- Emails are lowercased and trimmed
- Prevents duplicate accounts with different casing

---

## Authentication Flow

### 1. User Registration (handled by `/api/tenants` endpoint)
```
POST /api/tenants/register
→ Creates tenant and user
→ Returns tokens
```

### 2. User Login
```
POST /api/auth/login
→ Validates credentials
→ Checks rate limits
→ Generates access + refresh tokens
→ Returns user and tenant info
```

### 3. Accessing Protected Routes
```
GET /api/protected
Authorization: Bearer <access_token>
→ Middleware validates token
→ Extracts user info
→ Route handler executes
```

### 4. Token Refresh
```
POST /api/auth/refresh
→ Validates refresh token
→ Generates new access + refresh tokens
→ Returns new tokens
```

### 5. Password Change
```
POST /api/auth/change-password
Authorization: Bearer <access_token>
→ Validates current password
→ Validates new password strength
→ Updates password hash
```

---

## Usage Examples

### Protecting a Route with Middleware

```typescript
import { authMiddleware } from './auth/middleware/auth';

app.use('/api/protected/*', authMiddleware);

app.get('/api/protected/data', (c) => {
  const user = c.get('user');
  return c.json({ data: 'protected', userId: user.userId });
});
```

### Role-Based Access Control

```typescript
import { authMiddleware, requireRole } from './auth/middleware/auth';

app.use('/api/admin/*', authMiddleware, requireRole(['admin', 'owner']));

app.get('/api/admin/users', (c) => {
  // Only admin and owner roles can access
  return c.json({ users: [] });
});
```

### Tenant Isolation

```typescript
import { authMiddleware, enforceTenantIsolation } from './auth/middleware/auth';

app.use('/api/products/*', authMiddleware, enforceTenantIsolation);

app.get('/api/products', async (c) => {
  const tenantId = c.get('userTenantId');
  // Query products filtered by tenantId
  const products = await db.select()
    .from(products)
    .where(eq(products.tenantId, tenantId));
  return c.json({ products });
});
```

### Using Helpers in Route Handlers

```typescript
import { requireAuth, requireRole } from './auth/helpers/auth-helper';

app.get('/api/custom', async (c) => {
  const user = await requireAuth(c);
  requireRole(['admin'])(user);
  return c.json({ message: 'Admin access' });
});
```

---

## Error Handling

All authentication errors follow consistent patterns:

### 401 Unauthorized
- Missing Authorization header
- Invalid token format
- Expired token
- Invalid token signature

### 403 Forbidden
- Insufficient role permissions
- Tenant access denied
- Cross-tenant access attempt

### 429 Too Many Requests
- Rate limit exceeded
- Includes `retryAfter` in seconds

### 404 Not Found
- User not found
- Tenant not found

### 500 Internal Server Error
- Database errors
- Unexpected exceptions

---

## Testing

### Manual Testing

```bash
# Login
curl -X POST http://localhost:8787/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "password": "password123"}'

# Get profile
curl http://localhost:8787/api/auth/me \
  -H "Authorization: Bearer <access_token>"

# Refresh token
curl -X POST http://localhost:8787/api/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refreshToken": "<refresh_token>"}'

# Change password
curl -X POST http://localhost:8787/api/auth/change-password \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword": "old", "newPassword": "NewPass123!"}'
```

---

## Related Documentation

- **`helpers/README.md`**: Detailed documentation for helper functions
- **`AUTHENTICATION_IMPLEMENTATION.md`**: Implementation details and security model
- **`../../API_DOCUMENTATION.md`**: Complete API documentation

---

## Notes

- JWT secrets should be configured via environment variables in production
- Token blacklisting is not implemented (stateless approach)
- Rate limiting uses in-memory storage (resets on worker restart)
- Password hashing uses SHA-256 (consider bcrypt/scrypt for production)
- Email uniqueness is enforced per tenant (same email can exist in different tenants)

