# Auth Helpers

## Overview

The `helpers` directory contains utility functions for authentication and authorization that can be used directly in route handlers. These helpers provide a convenient way to enforce authentication and authorization checks within individual route handlers, offering more granular control than middleware-based approaches.

## Files

- `auth-helper.ts` - Authentication and authorization helper functions

## Functions

### `requireAuth(c: Context): Promise<AuthUser>`

Requires authentication for a route handler. Throws an error if authentication fails.

**Parameters:**
- `c: Context` - Hono context object

**Returns:**
- `Promise<AuthUser>` - Authenticated user object

**Throws:**
- `Error` - If authorization header is missing, invalid, or token is invalid/expired

**AuthUser Interface:**
```typescript
interface AuthUser {
  userId: string;      // UUID
  tenantId: string;    // UUID
  email: string;       // Email address
  role: string;        // User role ('owner' | 'admin' | 'staff')
}
```

**Example Usage:**
```typescript
import { requireAuth } from '../helpers/auth-helper';

app.get('/protected', async (c) => {
  const user = await requireAuth(c);
  return c.json({ message: `Hello ${user.email}` });
});
```

**Error Handling:**
- Throws `Error` with message `"Authorization header missing or invalid"` if header is missing
- Throws `Error` with message `"Invalid or expired token"` if token verification fails

### `withAuth(handler: (c: Context) => Promise<Response>)`

Wrapper function to apply authentication to route handlers. Automatically handles authentication errors and sets user in context.

**Parameters:**
- `handler: (c: Context) => Promise<Response>` - Route handler function

**Returns:**
- `(c: Context) => Promise<Response>` - Wrapped handler with authentication

**Example Usage:**
```typescript
import { withAuth } from '../helpers/auth-helper';

app.get('/protected', withAuth(async (c) => {
  const user = c.get('user');
  return c.json({ user });
}));
```

**Behavior:**
1. Calls `requireAuth` to authenticate the request
2. Sets authenticated user in context using `c.set('user', user)`
3. Calls the provided handler function
4. Returns `401` status with error message if authentication fails

**Error Responses:**
- Status Code: `401 Unauthorized`
- Response Body: `{ error: string }`

### `requireRole(allowedRoles: string[])`

Creates a function that checks if user has required role. Returns a function that throws an error if the user's role is not in the allowed roles list.

**Parameters:**
- `allowedRoles: string[]` - Array of allowed role names (e.g., `['admin', 'owner']`)

**Returns:**
- `(user: AuthUser) => void` - Function that throws error if user doesn't have required role

**Throws:**
- `Error` - If user's role is not in the allowed roles list

**Error Message Format:**
```
"Insufficient permissions. Required: [roles], Current: [user-role]"
```

**Example Usage:**
```typescript
import { requireAuth, requireRole } from '../helpers/auth-helper';

app.get('/admin-only', async (c) => {
  const user = await requireAuth(c);
  requireRole(['admin', 'owner'])(user);
  return c.json({ message: 'Admin access granted' });
});
```

### `requireTenantAccess(tenantId: string)`

Creates a function that checks if user can access a specific tenant. Returns a function that throws an error if the user's tenantId doesn't match the requested tenantId.

**Parameters:**
- `tenantId: string` - Tenant ID to check access for

**Returns:**
- `(user: AuthUser) => void` - Function that throws error if user cannot access tenant

**Throws:**
- `Error` - If user's tenantId doesn't match the requested tenantId

**Error Message:**
```
"Access denied to this tenant"
```

**Example Usage:**
```typescript
import { requireAuth, requireTenantAccess } from '../helpers/auth-helper';

app.get('/tenant/:tenantId', async (c) => {
  const user = await requireAuth(c);
  requireTenantAccess(c.req.param('tenantId'))(user);
  return c.json({ message: 'Tenant access granted' });
});
```

## Dependencies

### Internal Dependencies
- `../utils/auth` - Token verification utilities (`verifyAccessToken`)

### External Dependencies
- `hono` - Web framework for context handling (`Context` type)

## Integration

These helpers are used as an alternative to middleware-based authentication. They provide more granular control over authentication within individual route handlers, allowing for:

- Custom error handling logic
- Conditional authentication
- Fine-grained authorization checks
- Integration with route-specific logic

**When to use helpers vs middleware:**
- Use **helpers** when you need custom authentication logic or conditional authentication
- Use **middleware** when you want consistent authentication across multiple routes

## Error Handling

All helper functions that fail authentication will result in:
- Status Code: `401 Unauthorized`
- Response Body: `{ error: string }`

Common error messages:
- `"Authorization header missing or invalid"`
- `"Invalid or expired token"`
- `"Insufficient permissions. Required: [roles], Current: [role]"`
- `"Access denied to this tenant"`

## Usage Patterns

### Basic Authentication
```typescript
app.get('/protected', async (c) => {
  const user = await requireAuth(c);
  return c.json({ user });
});
```

### Authentication with Wrapper
```typescript
app.get('/protected', withAuth(async (c) => {
  const user = c.get('user');
  return c.json({ user });
}));
```

### Role-Based Authorization
```typescript
app.get('/admin', async (c) => {
  const user = await requireAuth(c);
  requireRole(['admin', 'owner'])(user);
  return c.json({ message: 'Admin area' });
});
```

### Tenant Access Control
```typescript
app.get('/tenant/:tenantId/data', async (c) => {
  const user = await requireAuth(c);
  requireTenantAccess(c.req.param('tenantId'))(user);
  return c.json({ data: 'tenant-specific data' });
});
```

### Combined Authorization
```typescript
app.get('/admin/:tenantId', async (c) => {
  const user = await requireAuth(c);
  requireRole(['admin', 'owner'])(user);
  requireTenantAccess(c.req.param('tenantId'))(user);
  return c.json({ message: 'Authorized' });
});
```
