# Directory Structure

This document outlines the organized directory structure of the Shop Edge e-commerce API.

## Overview

The codebase is organized into feature-based modules with clear separation of concerns:

```
src/
├── auth/                    # Authentication module
│   ├── index.ts            # Auth module exports
│   ├── middleware/         # Authentication middleware
│   │   └── auth.ts        # Auth middleware (JWT, roles, tenant access)
│   ├── routes/            # Authentication routes
│   │   └── auth.ts        # Login, logout, refresh, profile endpoints
│   └── utils/             # Authentication utilities
│       └── auth.ts        # Password hashing, JWT handling, rate limiting
├── tenants/               # Tenant management module
│   ├── index.ts          # Tenant module exports
│   ├── routes/           # Tenant routes
│   │   └── tenants.ts    # Tenant CRUD, user management
│   └── services/         # Tenant business logic (future)
├── products/             # Product management module
│   ├── index.ts         # Product module exports
│   └── routes/          # Product routes
│       └── products.ts   # Product CRUD operations
├── lib/                  # Shared utilities and libraries
│   ├── database/         # Database utilities
│   │   ├── index.ts     # Database exports
│   │   └── db.ts        # Database connection and configuration
│   ├── validation/       # Validation schemas
│   │   ├── index.ts     # Validation exports
│   │   └── schemas.ts   # Zod schemas for all entities
│   └── openapi/         # API documentation
│       ├── index.ts    # OpenAPI exports
│       └── openapi.ts   # OpenAPI specification and docs
├── middleware/           # General middleware
│   └── index.ts         # Middleware exports
├── db/                   # Database schema and migrations
│   ├── DB_README.md     # Database documentation
│   └── schema.ts        # Drizzle ORM schema definitions
├── test/                 # Test files
│   ├── health.test.ts   # Health check tests
│   ├── products.test.ts # Product tests
│   └── setup.ts         # Test setup utilities
└── index.ts             # Main application entry point
```

## Module Organization

### 🔐 Authentication Module (`src/auth/`)

**Purpose**: Handles all authentication and authorization concerns.

**Structure**:
- `middleware/auth.ts` - JWT validation, role-based access, tenant isolation
- `routes/auth.ts` - Login, logout, refresh token, profile management
- `utils/auth.ts` - Password hashing, JWT generation, rate limiting

**Key Features**:
- Multi-tenant authentication
- Role-based access control (owner, admin, staff)
- Secure password handling with bcrypt
- JWT token management
- Rate limiting for security

### 🏢 Tenant Management Module (`src/tenants/`)

**Purpose**: Manages tenant accounts and user management within tenants.

**Structure**:
- `routes/tenants.ts` - Tenant CRUD, user management
- `services/` - Business logic (future expansion)

**Key Features**:
- Tenant registration and management
- User creation within tenants
- Tenant-scoped operations
- Role-based tenant access

### 📦 Products Module (`src/products/`)

**Purpose**: Handles product catalog management.

**Structure**:
- `routes/products.ts` - Product CRUD operations

**Key Features**:
- Multi-tenant product isolation
- Product lifecycle management
- Tenant-scoped product access

### 🛠️ Shared Libraries (`src/lib/`)

**Purpose**: Common utilities and shared functionality.

**Structure**:
- `database/` - Database connection and configuration
- `validation/` - Zod schemas for request/response validation
- `openapi/` - API documentation generation

### 🗄️ Database (`src/db/`)

**Purpose**: Database schema and migration management.

**Structure**:
- `schema.ts` - Drizzle ORM schema definitions
- `DB_README.md` - Database documentation

## Import Patterns

### Module Imports
```typescript
// Import entire modules
import { auth } from './auth';
import { tenants } from './tenants';
import { products } from './products';

// Import specific utilities
import { hashPassword, verifyPassword } from './auth/utils/auth';
import { authMiddleware, requireRole } from './auth/middleware/auth';
```

### Cross-Module Dependencies
```typescript
// Authentication utilities used by tenant management
import { hashPassword, generateAccessToken } from '../../auth/utils/auth';
import { authMiddleware, requireRole } from '../../auth/middleware/auth';

// Database and validation used across modules
import { createDb } from '../../lib/database/db';
import { LoginSchema, UserSchema } from '../../lib/validation/schemas';
```

## Benefits of This Structure

### 🎯 **Clear Separation of Concerns**
- Each module handles a specific domain
- Authentication logic is isolated and reusable
- Business logic is separated from infrastructure

### 🔧 **Maintainability**
- Easy to locate and modify specific functionality
- Clear boundaries between modules
- Reduced coupling between features

### 🚀 **Scalability**
- Easy to add new modules (e.g., `orders/`, `payments/`)
- Simple to extend existing modules
- Clear patterns for new developers

### 🧪 **Testability**
- Each module can be tested independently
- Clear interfaces between modules
- Easy to mock dependencies

### 👥 **Team Collaboration**
- Multiple developers can work on different modules
- Clear ownership of different areas
- Reduced merge conflicts

## Adding New Modules

To add a new feature module (e.g., `orders`):

1. **Create module directory**:
   ```bash
   mkdir -p src/orders/{routes,services,utils}
   ```

2. **Create module structure**:
   ```typescript
   // src/orders/index.ts
   export { orders } from './routes/orders';
   export * from './services/orderService';
   ```

3. **Add to main application**:
   ```typescript
   // src/index.ts
   import { orders } from './orders';
   app.route('/api/orders', orders);
   ```

4. **Follow established patterns**:
   - Use consistent naming conventions
   - Follow the same directory structure
   - Implement proper error handling
   - Add authentication middleware where needed

## Best Practices

### 📁 **File Organization**
- Keep related files together
- Use descriptive directory names
- Maintain consistent structure across modules

### 🔗 **Import Management**
- Use relative imports within modules
- Use absolute imports for shared utilities
- Keep import paths clean and readable

### 🛡️ **Security**
- Apply authentication middleware consistently
- Validate all inputs using schemas
- Implement proper error handling

### 📝 **Documentation**
- Document module purposes and responsibilities
- Keep README files updated
- Use clear naming conventions

This organized structure makes the codebase more maintainable, scalable, and easier for teams to work with.
