# Authentication & Tenant Management Guide

This guide explains how to use the authentication and tenant management system in your e-commerce API.

## Overview

The system provides:
- **Multi-tenant architecture** with tenant isolation
- **Secure authentication** with JWT tokens
- **Role-based access control** (owner, admin, staff)
- **Password security** with bcrypt hashing
- **Rate limiting** for authentication attempts

## Security Features

### Password Security
- **bcrypt hashing** with 12 salt rounds
- **Strong password requirements**:
  - Minimum 8 characters
  - At least one uppercase letter
  - At least one lowercase letter
  - At least one number
  - At least one special character (@$!%*?&)
  - No consecutive identical characters
  - No common keyboard patterns

### Rate Limiting
- **5 failed attempts** per email address
- **15-minute lockout** after max attempts
- **IP-based tracking** for additional security

### JWT Security
- **Short-lived access tokens** (15 minutes)
- **Longer refresh tokens** (7 days)
- **Separate secrets** for access and refresh tokens
- **Automatic token rotation** on refresh

## API Endpoints

### Authentication Endpoints

#### 1. Register New Tenant
```http
POST /api/tenants/register
Content-Type: application/json

{
  "tenantName": "My Company",
  "email": "owner@mycompany.com",
  "password": "SecurePass123!"
}
```

**Response:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "user-uuid",
    "tenantId": "tenant-uuid",
    "email": "owner@mycompany.com",
    "role": "owner",
    "createdAt": 1640995200
  },
  "tenant": {
    "id": "tenant-uuid",
    "name": "My Company",
    "createdAt": 1640995200
  }
}
```

#### 2. Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "owner@mycompany.com",
  "password": "SecurePass123!",
  "tenantId": "tenant-uuid"
}
```

**Response:** Same as registration response.

#### 3. Refresh Token
```http
POST /api/auth/refresh
Content-Type: application/json

{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

#### 4. Get Current User
```http
GET /api/auth/me
Authorization: Bearer <access-token>
```

#### 5. Change Password
```http
POST /api/auth/change-password
Authorization: Bearer <access-token>
Content-Type: application/json

{
  "currentPassword": "OldPass123!",
  "newPassword": "NewSecurePass456!"
}
```

#### 6. Logout
```http
POST /api/auth/logout
Authorization: Bearer <access-token>
```

### Tenant Management Endpoints

#### 1. Get Tenant Info
```http
GET /api/tenants/{tenantId}
Authorization: Bearer <access-token>
```

#### 2. Update Tenant
```http
PUT /api/tenants/{tenantId}
Authorization: Bearer <access-token>
Content-Type: application/json

{
  "name": "Updated Company Name"
}
```

#### 3. Get Tenant Users
```http
GET /api/tenants/{tenantId}/users
Authorization: Bearer <access-token>
```

#### 4. Create New User
```http
POST /api/tenants/{tenantId}/users
Authorization: Bearer <access-token>
Content-Type: application/json

{
  "email": "staff@mycompany.com",
  "password": "SecurePass123!",
  "role": "staff"
}
```

## Frontend Integration

### 1. Registration Flow
```javascript
// Register new tenant
const registerResponse = await fetch('/api/tenants/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    tenantName: 'My Company',
    email: 'owner@mycompany.com',
    password: 'SecurePass123!'
  })
});

const { accessToken, refreshToken, user, tenant } = await registerResponse.json();

// Store tokens securely
localStorage.setItem('accessToken', accessToken);
localStorage.setItem('refreshToken', refreshToken);
```

### 2. Login Flow
```javascript
// Login to existing tenant
const loginResponse = await fetch('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: 'owner@mycompany.com',
    password: 'SecurePass123!',
    tenantId: 'tenant-uuid'
  })
});

const { accessToken, refreshToken, user, tenant } = await loginResponse.json();
```

### 3. Making Authenticated Requests
```javascript
// Include token in requests
const response = await fetch('/api/products', {
  headers: {
    'Authorization': `Bearer ${accessToken}`,
    'Content-Type': 'application/json'
  }
});
```

### 4. Token Refresh
```javascript
// Automatically refresh expired tokens
async function makeAuthenticatedRequest(url, options = {}) {
  let token = localStorage.getItem('accessToken');
  
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        'Authorization': `Bearer ${token}`
      }
    });
    
    if (response.status === 401) {
      // Token expired, try to refresh
      const refreshToken = localStorage.getItem('refreshToken');
      const refreshResponse = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken })
      });
      
      if (refreshResponse.ok) {
        const { accessToken: newAccessToken, refreshToken: newRefreshToken } = await refreshResponse.json();
        localStorage.setItem('accessToken', newAccessToken);
        localStorage.setItem('refreshToken', newRefreshToken);
        
        // Retry original request
        return fetch(url, {
          ...options,
          headers: {
            ...options.headers,
            'Authorization': `Bearer ${newAccessToken}`
          }
        });
      } else {
        // Refresh failed, redirect to login
        window.location.href = '/login';
        return;
      }
    }
    
    return response;
  } catch (error) {
    console.error('Request failed:', error);
    throw error;
  }
}
```

## Environment Variables

Add these to your environment configuration:

```bash
# JWT Secrets (use strong, unique secrets in production)
JWT_SECRET=your-super-secret-jwt-key-change-in-production
JWT_REFRESH_SECRET=your-super-secret-refresh-key-change-in-production
```

## Database Migration

The authentication system uses the existing database schema. No additional migrations are needed as the `tenants` and `users` tables are already defined in your schema.

## Security Best Practices

1. **Use HTTPS** in production
2. **Set strong JWT secrets** (32+ characters)
3. **Implement token blacklisting** for logout (optional)
4. **Use secure password storage** (already implemented with bcrypt)
5. **Implement CSRF protection** for web applications
6. **Set secure cookie flags** if using cookies
7. **Implement proper CORS** configuration
8. **Monitor authentication attempts** for suspicious activity

## Error Handling

The API returns appropriate HTTP status codes:

- `200` - Success
- `201` - Created
- `400` - Bad Request (validation errors)
- `401` - Unauthorized (invalid credentials)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found
- `409` - Conflict (email already exists)
- `429` - Too Many Requests (rate limited)
- `500` - Internal Server Error

## Role-Based Access Control

- **Owner**: Full access to tenant and all resources
- **Admin**: Can manage users and most resources
- **Staff**: Limited access to assigned resources

Use the middleware to protect routes:

```typescript
// Require authentication
app.get('/protected', authMiddleware, handler);

// Require specific role
app.get('/admin-only', authMiddleware, requireRole(['owner', 'admin']), handler);

// Require tenant access
app.get('/tenant-resource', authMiddleware, requireTenantAccess, handler);
```

## Testing

Use the provided test endpoints to verify your authentication system:

```bash
# Test registration
curl -X POST http://localhost:8787/api/tenants/register \
  -H "Content-Type: application/json" \
  -d '{"tenantName":"Test Company","email":"test@example.com","password":"TestPass123!"}'

# Test login
curl -X POST http://localhost:8787/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"TestPass123!","tenantId":"tenant-uuid"}'
```

This authentication system provides enterprise-grade security for your multi-tenant e-commerce platform.
