# Test Directory

This directory contains all test files for the Shop Edge API. The tests are written using Vitest and run in a Cloudflare Workers environment simulated by Miniflare.

## Overview

The test suite provides comprehensive coverage for API endpoints, ensuring that all functionality works correctly in the Cloudflare Workers environment. Tests are designed to validate:

- API endpoint behavior and responses
- Database operations and migrations
- Multi-tenant isolation
- Input validation and error handling
- Business logic correctness

## Testing Framework

### Vitest
- **Framework**: Vitest (v3.2.4)
- **Environment**: Miniflare (Cloudflare Workers simulation)
- **Test Runner**: Vitest with Cloudflare Workers bindings

### Configuration
Tests are configured in `vitest.config.ts` at the project root:
- Uses `miniflare` environment for Cloudflare Workers simulation
- Provides test bindings: `DB`, `TENANT_KV`, `ASSETS`
- Globals enabled for convenience (`describe`, `it`, `expect`, etc.)
- Setup file: `./src/test/setup.ts` runs before each test

## Test Setup

### `setup.ts`
The setup file (`src/test/setup.ts`) runs before each test and performs the following:

1. **Database Initialization**: Creates a fresh D1 database instance for each test
2. **Schema Setup**: Initializes Drizzle ORM with the application schema
3. **Migrations**: Runs all database migrations from the `./drizzle` directory
4. **Context Storage**: Stores the database instance in the test context (`ctx.db`)

**Key Features**:
- Isolated database per test (via `beforeEach`)
- Automatic migration execution
- Schema-aware database operations

## Test Files

### `health.test.ts`
Tests the health check endpoints of the API.

**Endpoints Tested**:
- `GET /` - Root endpoint
  - Returns API status message
  - Includes timestamp
  - Status: 200
  
- `GET /api/health` - Health check endpoint
  - Returns health status
  - Includes timestamp
  - Status: 200

**Test Cases**:
- Verifies correct response structure
- Validates status codes
- Checks timestamp presence

### `orders.test.ts`
Comprehensive tests for the Orders API endpoints.

**Endpoints Tested**:
- `POST /api/orders` - Create new order
- `GET /api/orders/{id}` - Get order by ID

**Test Setup**:
- Creates test tenant, site, category, product, variant, inventory, and user
- Cleans up test data before each test
- Sets up mock authentication token

**Test Cases**:
1. **Order Creation**:
   - Creates order with valid data
   - Generates order number in format `ORD-YYYY-NNNN`
   - Sets status to `pending`
   - Calculates subtotal, tax, shipping, and total correctly
   - Creates Stripe payment intent
   - Server-side price calculation (ignores frontend prices)
   
2. **Validation**:
   - Rejects orders with insufficient inventory
   - Rejects orders with invalid site ID
   - Rejects orders with inactive products
   
3. **Order Retrieval**:
   - Gets order by ID (requires authentication)

**Dependencies**:
- `../orders` - Orders route handler
- `../lib/database/db` - Database creation utility
- `../db/schema` - Database schema definitions
- Drizzle ORM for database operations

### `products.test.ts`
Comprehensive tests for the Products API endpoints.

**Endpoints Tested**:
- `GET /api/products` - List products
- `GET /api/products/:id` - Get single product
- `POST /api/products` - Create product
- `PUT /api/products/:id` - Update product
- `DELETE /api/products/:id` - Delete product

**Test Setup**:
- Creates test tenant and product
- Cleans up test data before each test

**Test Cases**:
1. **Product Listing** (`GET /api/products`):
   - Returns products for valid tenant
   - Requires `tenantId` query parameter
   - Validates UUID format for `tenantId`
   - Supports pagination (`limit`, `offset`)
   - Returns 400 for missing/invalid `tenantId`
   
2. **Product Retrieval** (`GET /api/products/:id`):
   - Returns single product by ID
   - Returns 404 for non-existent product
   - Returns 400 for invalid UUID format
   
3. **Product Creation** (`POST /api/products`):
   - Creates new product with valid data
   - Returns 201 with created product
   - Returns 400 for invalid data (empty title, negative price)
   - Returns 400 for missing required fields
   
4. **Product Update** (`PUT /api/products/:id`):
   - Updates existing product
   - Returns 200 with updated product
   - Returns 404 for non-existent product
   - Returns 400 for invalid update data
   
5. **Product Deletion** (`DELETE /api/products/:id`):
   - Deletes product successfully
   - Returns 200 with success message
   - Verifies product is deleted (subsequent GET returns 404)
   - Returns 404 for non-existent product

**Dependencies**:
- `../routes/products` - Products route handler
- `../lib/db` - Database creation utility (note: different import path than orders test)
- `../db/schema` - Database schema definitions

## Running Tests

### Commands
```bash
# Run all tests in watch mode
npm test

# Run tests with interactive UI
npm run test:ui

# Run tests once (CI mode)
npm run test:run

# Run tests with coverage
npm run test:coverage
```

### Test Execution
- Tests run in isolated Miniflare environment
- Each test gets a fresh database instance
- Migrations run automatically before each test
- Tests can access Cloudflare bindings via `ctx.env`

## Test Structure

### Pattern
```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { routeHandler } from '../module';

describe('Module Name', () => {
  let app: Hono;
  let db: ReturnType<typeof createDb>;
  
  beforeEach(async (ctx) => {
    // Setup test environment
    app = new Hono();
    app.route('/api/route', routeHandler);
    db = createDb(ctx.env);
    // Clean up and create test data
  });
  
  describe('Endpoint Name', () => {
    it('should do something', async () => {
      // Test implementation
    });
  });
});
```

### Best Practices
1. **Isolation**: Each test is independent and cleans up after itself
2. **Setup**: Use `beforeEach` to create fresh test data
3. **Cleanup**: Delete test data before creating new data
4. **Mocking**: Mock external services (e.g., Stripe) when needed
5. **Validation**: Test both success and error cases
6. **Type Safety**: Use TypeScript types throughout tests

## Dependencies

### Runtime Dependencies
- `vitest` - Testing framework
- `@vitest/ui` - Interactive test UI
- `hono` - HTTP framework (for creating test app instances)
- `drizzle-orm` - Database ORM
- `zod` - Schema validation (used by route handlers)

### Dev Dependencies
- `miniflare` - Cloudflare Workers simulation
- `@cloudflare/workers-types` - TypeScript types for Cloudflare Workers

## Test Context

Tests have access to a context object (`ctx`) that provides:
- `ctx.env.DB` - D1 database instance
- `ctx.env.TENANT_KV` - KV namespace instance
- `ctx.env.ASSETS` - R2 bucket instance
- `ctx.db` - Drizzle database instance (set by setup.ts)

## Integration with Main Application

Tests import and use the same modules as the main application:
- Route handlers from `../module/routes/`
- Database utilities from `../lib/database/`
- Schema definitions from `../db/schema`
- Validation schemas from `../lib/validation/`

This ensures tests validate the actual application code, not mocks or stubs.

## Future Test Coverage

Areas that could benefit from additional test coverage:
- Authentication and authorization flows
- Payment processing and webhooks
- Image upload and management
- Inventory management
- Tax calculation
- Multi-tenant isolation edge cases
- Error handling and edge cases
- Rate limiting
- Site builder functionality

## Notes

- Tests use real database operations (not mocks) for better integration testing
- Authentication is currently mocked in some tests - consider adding proper JWT token generation
- Some tests reference old schema structures (e.g., `productVariants`) that may need updating
- Test data cleanup ensures no cross-test contamination
