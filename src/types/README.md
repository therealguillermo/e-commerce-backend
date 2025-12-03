# Types Directory

This directory contains TypeScript type definitions and module augmentations for the Shop Edge API.

## Overview

The types directory provides type definitions that extend and augment third-party library types, ensuring proper TypeScript support for Cloudflare Workers bindings and environment variables throughout the application.

## Files

### `hono-env.d.ts`

This file augments Hono's `Env` interface to include Cloudflare Workers bindings and environment variables.

#### Purpose
- Extends Hono's type system to recognize Cloudflare Workers bindings
- Provides type safety for environment variables
- Ensures TypeScript knows about available bindings in the Hono context

#### Type Definitions

**Module Augmentation**:
```typescript
declare module 'hono' {
  interface Env {
    Bindings: {
      // Cloudflare bindings and environment variables
    };
  }
}
```

**Bindings Defined**:

1. **`DB: D1Database`**
   - Cloudflare D1 database instance
   - Used for SQLite database operations
   - Accessed via `c.env.DB` in route handlers
   - Required binding

2. **`TENANT_KV: KVNamespace`**
   - Cloudflare KV namespace for tenant data
   - Used for caching and storing tenant-specific configuration
   - Accessed via `c.env.TENANT_KV` in route handlers
   - Required binding

3. **`ASSETS: R2Bucket`**
   - Cloudflare R2 bucket for asset storage
   - Used for storing images, files, and other static assets
   - Accessed via `c.env.ASSETS` in route handlers
   - Required binding

4. **`STRIPE_SECRET_KEY?: string`**
   - Stripe API secret key
   - Used for Stripe API authentication
   - Optional (can be set via wrangler.toml vars or secrets)
   - Accessed via `c.env.STRIPE_SECRET_KEY`

5. **`STRIPE_WEBHOOK_SECRET?: string`**
   - Stripe webhook signing secret
   - Used to verify webhook requests from Stripe
   - Optional (can be set via wrangler.toml vars or secrets)
   - Accessed via `c.env.STRIPE_WEBHOOK_SECRET`

6. **`STRIPE_ONBOARDING_RETURN_URL?: string`**
   - Return URL for Stripe Connect onboarding
   - Used after tenant completes Stripe onboarding
   - Optional
   - Accessed via `c.env.STRIPE_ONBOARDING_RETURN_URL`

7. **`STRIPE_ONBOARDING_REFRESH_URL?: string`**
   - Refresh URL for Stripe Connect onboarding
   - Used when tenant needs to refresh their Stripe connection
   - Optional
   - Accessed via `c.env.STRIPE_ONBOARDING_REFRESH_URL`

8. **`ENVIRONMENT?: string`**
   - Application environment identifier
   - Typically: `development`, `staging`, `production`
   - Optional
   - Accessed via `c.env.ENVIRONMENT`

## Usage in Application

### Accessing Bindings

In route handlers and middleware, bindings are accessed through the Hono context:

```typescript
import { Context } from 'hono';

app.get('/api/example', (c: Context) => {
  // Access D1 database
  const db = c.env.DB;
  
  // Access KV namespace
  const kv = c.env.TENANT_KV;
  
  // Access R2 bucket
  const r2 = c.env.ASSETS;
  
  // Access environment variables
  const stripeKey = c.env.STRIPE_SECRET_KEY;
  const environment = c.env.ENVIRONMENT;
  
  return c.json({ message: 'Success' });
});
```

### Type Safety

The type definitions ensure:
- **Autocomplete**: IDE provides autocomplete for available bindings
- **Type Checking**: TypeScript validates binding access at compile time
- **Documentation**: Types serve as documentation for available bindings
- **Refactoring Safety**: Changes to bindings are caught by TypeScript

## Configuration

### Development (`wrangler.toml`)

Bindings are configured in `wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "shop-edge-db"
database_id = "..."

[[kv_namespaces]]
binding = "TENANT_KV"
id = "..."

[[r2_buckets]]
binding = "ASSETS"
bucket_name = "shop-edge-assets"

[vars]
ENVIRONMENT = "development"
STRIPE_SECRET_KEY = "sk_test_..."
STRIPE_WEBHOOK_SECRET = "whsec_..."
```

### Production

In production, bindings are configured via:
- Cloudflare Dashboard
- Wrangler CLI
- Cloudflare API

Environment variables can be set as:
- **Secrets**: For sensitive data (e.g., `STRIPE_SECRET_KEY`)
- **Vars**: For non-sensitive configuration (e.g., `ENVIRONMENT`)

## Dependencies

### Required Type Packages
- `@cloudflare/workers-types` - Provides `D1Database`, `KVNamespace`, `R2Bucket` types
- `hono` - Provides the `Env` interface to augment

### TypeScript Configuration

The types are automatically included when:
- TypeScript is configured to include `.d.ts` files
- The file follows the naming convention `*.d.ts`
- The module augmentation matches the imported module (`'hono'`)

## Integration with Other Modules

### Database Module (`src/lib/database/db.ts`)
- Uses `DB` binding to create database connections
- Type-safe access to D1 database

### Payments Module (`src/payments/`)
- Uses `STRIPE_SECRET_KEY` for Stripe API calls
- Uses `STRIPE_WEBHOOK_SECRET` for webhook verification
- Uses `STRIPE_ONBOARDING_*` URLs for Connect flows

### Images Module (`src/images/`)
- Uses `ASSETS` binding for R2 storage operations
- Stores and retrieves images from R2 bucket

### Auth Module (`src/auth/`)
- May use `TENANT_KV` for caching tenant configurations
- Uses `ENVIRONMENT` for environment-specific behavior

### Test Module (`src/test/`)
- Test configuration in `vitest.config.ts` provides mock bindings
- Tests use the same type definitions for consistency

## Best Practices

1. **Type Safety**: Always use typed context (`c: Context`) to access bindings
2. **Optional Checks**: Check for optional bindings before use:
   ```typescript
   if (!c.env.STRIPE_SECRET_KEY) {
     throw new Error('STRIPE_SECRET_KEY not configured');
   }
   ```
3. **Documentation**: Keep type definitions in sync with actual bindings
4. **Consistency**: Use the same binding names across all environments

## Future Enhancements

Potential additions to the type definitions:
- Additional Stripe configuration options
- Custom environment variables for feature flags
- Analytics and monitoring bindings
- Cache bindings (if using Cloudflare Cache API)
- Durable Objects bindings (if needed)
- Queue bindings (if using Cloudflare Queues)

## Notes

- The `export {}` statement at the end makes this file a module, enabling module augmentation
- Module augmentation only works when the file is treated as a module (not a script)
- Type definitions are global once imported/loaded by TypeScript
- Changes to type definitions require TypeScript server restart in some IDEs
