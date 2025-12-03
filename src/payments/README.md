# Payments Module

The payments module handles all payment processing, Stripe integration, webhook handling, and tenant finance management for the e-commerce platform.

## Overview

This module provides three main areas of functionality:
1. **Payment Confirmation** - Endpoints for confirming payments after frontend Stripe.js integration
2. **Stripe Webhooks** - Webhook handler for processing Stripe events asynchronously
3. **Tenant Finance Management** - Endpoints for managing Stripe connected accounts, payouts, and financial data

## Module Structure

```
src/payments/
├── index.ts                 # Module exports
├── routes/
│   ├── payments.ts          # Payment confirmation endpoints
│   ├── tenant-finance.ts    # Tenant finance management endpoints
│   └── webhooks.ts          # Stripe webhook handler
└── services/
    └── stripe-service.ts    # Stripe API service wrapper
```

## Dependencies

### Internal Dependencies
- `src/lib/database/db` - Database connection factory
- `src/db/schema` - Database schema definitions (orders, tenantStripeAccounts, processedWebhookEvents)
- `src/lib/validation/schemas` - Zod validation schemas
- `src/auth/middleware/auth` - Authentication middleware (for finance routes)
- `src/orders/helpers/inventory-helpers` - Inventory management helpers (decreaseInventory, restoreInventory)
- `src/orders/helpers/tax-helpers` - Tax calculation helpers (calculateStripeFee)

### External Dependencies
- `@hono/zod-openapi` - OpenAPI route definitions
- `stripe` - Stripe SDK for Node.js/Workers
- `drizzle-orm` - Database ORM
- `zod` - Schema validation

### Environment Variables
- `STRIPE_SECRET_KEY` - Stripe secret API key (required for production)
- `STRIPE_WEBHOOK_SECRET` - Stripe webhook signing secret (required for webhooks)
- `STRIPE_ONBOARDING_RETURN_URL` - Return URL for Stripe onboarding flow
- `STRIPE_ONBOARDING_REFRESH_URL` - Refresh URL for Stripe onboarding flow
- `ENVIRONMENT` - Environment mode (development/production)

## Routes

### Payment Confirmation Routes (`/api`)

#### POST `/api/orders/{id}/payments/confirm`

Confirm payment for an order after frontend confirms payment with Stripe.js.

**Authentication:** Not required (public endpoint)

**Request:**
- **Path Parameters:**
  - `id` (string, UUID) - Order ID
- **Body:**
  ```json
  {
    "paymentIntentId": "pi_1234567890"
  }
  ```

**Response:**
- **200 OK:** Payment confirmed
  ```json
  {
    "order": {
      "id": "uuid",
      "status": "processing",
      "paymentStatus": "succeeded",
      ...
    }
  }
  ```
- **400 Bad Request:** Payment intent ID mismatch, Stripe not configured, or payment intent not found
- **404 Not Found:** Order not found

**Behavior:**
- Verifies payment intent ID matches the order
- Retrieves payment intent status from Stripe
- Updates order payment status and order status:
  - `succeeded` → `paymentStatus: 'succeeded'`, `status: 'processing'`
  - `requires_payment_method` or `canceled` → `paymentStatus: 'failed'`, `status: 'pending'`
  - Other statuses → `paymentStatus: 'pending'`
- Returns updated order

**Error Handling:**
- Returns error if Stripe is not configured (suggests using mock endpoint)
- Validates payment intent ID matches order
- Handles Stripe API errors gracefully

---

#### POST `/api/orders/{id}/payments/mock`

Mock payment endpoint for testing. Simulates a successful or failed payment without Stripe integration.

**Authentication:** Not required (public endpoint)

**Request:**
- **Path Parameters:**
  - `id` (string, UUID) - Order ID
- **Body:**
  ```json
  {
    "success": true  // Optional, defaults to true
  }
  ```

**Response:**
- **200 OK:** Payment mocked successfully
  ```json
  {
    "order": {
      "id": "uuid",
      "status": "processing",
      "paymentStatus": "succeeded",
      ...
    }
  }
  ```
- **400 Bad Request:** Mock payments disabled in production, order payment already succeeded, or order not found
- **404 Not Found:** Order not found

**Behavior:**
- Only available when `ENVIRONMENT === 'development'` or `STRIPE_SECRET_KEY` is not set
- Prevents mock payments if order already has `paymentStatus: 'succeeded'`
- Updates order based on `success` parameter:
  - `success: true` → `paymentStatus: 'succeeded'`, `status: 'processing'`
  - `success: false` → `paymentStatus: 'failed'`, `status: 'pending'`
- Returns updated order

**Use Cases:**
- Local development without Stripe account
- Testing payment flows
- CI/CD testing

---

### Webhook Routes (`/api/webhooks`)

#### POST `/api/webhooks/stripe`

Stripe webhook endpoint for processing asynchronous payment events.

**Authentication:** Not required (webhook endpoint)

**Request:**
- **Headers:**
  - `stripe-signature` (required) - Stripe webhook signature for verification
- **Body:** Raw Stripe event JSON

**Response:**
- **200 OK:** Event processed successfully
  ```json
  {
    "received": true
  }
  ```
- **400 Bad Request:** Missing signature header or invalid signature
- **500 Internal Server Error:** Processing error (Stripe will retry)

**Supported Events:**
1. **`payment_intent.succeeded`**
   - Updates order: `paymentStatus: 'succeeded'`, `status: 'processing'`
   - Calculates and stores Stripe fee (if tenant absorbs fee)
   - Updates tax amount if Stripe Tax was used
   - Does NOT deduct inventory (inventory is deducted on order creation)

2. **`payment_intent.payment_failed`**
   - Updates order: `paymentStatus: 'failed'`
   - Keeps order status as `pending` (allows retry)

3. **`payment_intent.canceled`**
   - Updates order: `paymentStatus: 'failed'`
   - Keeps order status as `pending`

4. **`charge.refunded`**
   - Updates order: `paymentStatus: 'refunded'`, `status: 'refunded'`
   - Restores inventory for all order items

**Idempotency:**
- Uses `processedWebhookEvents` table to track processed events
- Prevents duplicate processing of the same Stripe event
- Events are marked as processed only after successful handling

**Security:**
- Verifies webhook signature using Stripe webhook secret
- Uses async webhook verification compatible with Cloudflare Workers
- Rejects requests without valid signature

**Error Handling:**
- Logs errors but does not mark event as processed on failure
- Allows Stripe to retry failed webhook deliveries
- Returns 500 status to trigger Stripe retry mechanism

---

### Tenant Finance Routes (`/api/finance`)

All finance routes require authentication and authorization (owner or admin role).

#### POST `/api/finance/tenants/{tenantId}/account`

Create or retrieve a Stripe connected account for a tenant.

**Authentication:** Required (Bearer token)

**Authorization:** Must be owner or admin of the tenant

**Request:**
- **Path Parameters:**
  - `tenantId` (string, UUID) - Tenant ID
- **Body (optional):**
  ```json
  {
    "email": "tenant@example.com",
    "country": "US",
    "businessType": "company",
    "defaultCurrency": "USD",
    "metadata": {}
  }
  ```

**Response:**
- **200 OK:** Account already exists (idempotent)
- **201 Created:** Account created successfully
  ```json
  {
    "account": {
      "id": "uuid",
      "tenantId": "uuid",
      "stripeAccountId": "acct_1234567890",
      "status": "pending",
      "chargesEnabled": false,
      "payoutsEnabled": false,
      "detailsSubmitted": false,
      "capabilities": {},
      "requirements": {
        "currentlyDue": [],
        "disabledReason": null,
        "dueBy": null
      },
      "lastOnboarding": null,
      "snapshotUpdatedAt": null,
      "financeSnapshot": null,
      "createdAt": 1234567890,
      "updatedAt": 1234567890
    }
  }
  ```
- **400 Bad Request:** Invalid request
- **403 Forbidden:** Insufficient permissions or access denied

**Behavior:**
- Creates Stripe Standard connected account if it doesn't exist
- Returns existing account if already created (idempotent)
- Syncs account status and capabilities from Stripe
- Stores account metadata in `tenantStripeAccounts` table

**Account Status Values:**
- `pending` - Account created but details not submitted
- `active` - Charges and payouts enabled
- `limited` - Only charges or payouts enabled
- `restricted` - Account disabled due to requirements
- `review` - Account under review

---

#### GET `/api/finance/tenants/{tenantId}/account`

Get Stripe connected account information for a tenant.

**Authentication:** Required (Bearer token)

**Authorization:** Must be owner or admin of the tenant

**Request:**
- **Path Parameters:**
  - `tenantId` (string, UUID) - Tenant ID
- **Query Parameters:**
  - `refresh` (boolean, optional) - Force refresh from Stripe API

**Response:**
- **200 OK:**
  ```json
  {
    "account": {
      "id": "uuid",
      "tenantId": "uuid",
      "stripeAccountId": "acct_1234567890",
      "status": "active",
      "chargesEnabled": true,
      "payoutsEnabled": true,
      "detailsSubmitted": true,
      "capabilities": {
        "card_payments": "active",
        "transfers": "active"
      },
      "requirements": {
        "currentlyDue": [],
        "disabledReason": null,
        "dueBy": null
      },
      "lastOnboarding": {
        "url": "https://connect.stripe.com/...",
        "createdAt": 1234567890
      },
      "snapshotUpdatedAt": 1234567890,
      "financeSnapshot": {...},
      "createdAt": 1234567890,
      "updatedAt": 1234567890
    }
  }
  ```
- **404 Not Found:** Connected account not found

**Behavior:**
- Returns cached account data from database
- If `refresh=true`, fetches fresh data from Stripe and updates database
- Syncs account status, capabilities, and requirements

---

#### POST `/api/finance/tenants/{tenantId}/account/onboarding-link`

Generate a Stripe onboarding link for the connected account.

**Authentication:** Required (Bearer token)

**Authorization:** Must be owner or admin of the tenant

**Request:**
- **Path Parameters:**
  - `tenantId` (string, UUID) - Tenant ID
- **Body (optional):**
  ```json
  {
    "returnUrl": "https://example.com/return",
    "refreshUrl": "https://example.com/refresh",
    "collect": "currently_due"
  }
  ```

**Response:**
- **200 OK:**
  ```json
  {
    "url": "https://connect.stripe.com/setup/...",
    "expiresAt": 1234567890,
    "state": "uuid",
    "returnUrl": "https://example.com/return?stripe_onboarding_state=uuid&stripe_onboarding_phase=return",
    "refreshUrl": "https://example.com/refresh?stripe_onboarding_state=uuid&stripe_onboarding_phase=refresh"
  }
  ```
- **400 Bad Request:** Missing onboarding URL configuration
- **404 Not Found:** Connected account not found

**Behavior:**
- Creates short-lived onboarding link (expires in ~24 hours)
- Appends state token to return/refresh URLs for tracking
- Stores onboarding URL and timestamp in database
- Frontend should open link in popup window

**Configuration:**
- Uses `STRIPE_ONBOARDING_RETURN_URL` and `STRIPE_ONBOARDING_REFRESH_URL` env vars if not provided in body
- State token allows tracking onboarding completion

---

#### GET `/api/finance/tenants/{tenantId}/financials`

Get financial snapshot including balances, payouts, and transactions.

**Authentication:** Required (Bearer token)

**Authorization:** Must be owner or admin of the tenant

**Request:**
- **Path Parameters:**
  - `tenantId` (string, UUID) - Tenant ID
- **Query Parameters:**
  - `forceRefresh` (boolean, optional) - Force refresh from Stripe API

**Response:**
- **200 OK:**
  ```json
  {
    "snapshot": {
      "fetchedAt": 1234567890,
      "balances": {
        "pending": [
          {
            "amount": 10000,
            "currency": "USD"
          }
        ],
        "available": [
          {
            "amount": 50000,
            "currency": "USD"
          }
        ],
        "instantAvailable": []
      },
      "payouts": [
        {
          "id": "po_1234567890",
          "amount": 30000,
          "currency": "USD",
          "status": "paid",
          "arrivalDate": 1234567890,
          "created": 1234567890,
          "method": "standard",
          "description": null,
          "statementDescriptor": null
        }
      ],
      "transactions": [
        {
          "id": "txn_1234567890",
          "amount": 10000,
          "currency": "USD",
          "type": "charge",
          "created": 1234567890,
          "description": "Order payment",
          "fee": 329,
          "net": 9671
        }
      ]
    },
    "stale": false
  }
  ```
- **404 Not Found:** Connected account not found

**Behavior:**
- Returns cached snapshot if available and not stale (< 5 minutes old)
- If `forceRefresh=true` or snapshot is stale, fetches fresh data from Stripe
- Caches snapshot in database for 5 minutes (configurable via `SNAPSHOT_TTL_SECONDS`)
- Returns up to 10 payouts and 25 transactions

**Caching:**
- Snapshot TTL: 5 minutes (300 seconds)
- Stale snapshots are automatically refreshed
- `stale: true` indicates cached data is older than TTL but was returned

---

#### POST `/api/finance/tenants/{tenantId}/payouts`

Create a payout from the connected account balance.

**Authentication:** Required (Bearer token)

**Authorization:** Must be owner or admin of the tenant

**Request:**
- **Path Parameters:**
  - `tenantId` (string, UUID) - Tenant ID
- **Body:**
  ```json
  {
    "amount": 10000,
    "currency": "USD",
    "method": "standard",
    "statementDescriptor": "Payout",
    "description": "Monthly payout",
    "metadata": {}
  }
  ```

**Response:**
- **200 OK:**
  ```json
  {
    "payout": {
      "id": "po_1234567890",
      "amount": 10000,
      "currency": "USD",
      "status": "pending",
      "arrivalDate": 1234567890,
      "created": 1234567890,
      "method": "standard",
      "description": "Monthly payout",
      "statementDescriptor": "Payout"
    },
    "snapshot": {...}
  }
  ```
- **404 Not Found:** Connected account not found

**Behavior:**
- Creates payout from connected account balance
- Refreshes finance snapshot after payout creation
- Returns payout details and updated snapshot

**Payout Methods:**
- `standard` - Standard payout (2-7 business days)
- `instant` - Instant payout (available balance only, additional fee)

---

## Services

### StripeService (`services/stripe-service.ts`)

Wrapper service for Stripe API interactions, optimized for Cloudflare Workers.

**Key Features:**
- Uses Fetch API instead of Node.js HTTP client (Workers-compatible)
- Async webhook signature verification using Web Crypto API
- Direct fetch fallback for PaymentIntent creation (more reliable in Workers)
- Custom error handling with `StripeApiError` class

**Main Methods:**

#### Payment Intent Methods
- `createPaymentIntent(params)` - Create a PaymentIntent with optional Stripe Tax
- `confirmPaymentIntent(id)` - Confirm a PaymentIntent
- `cancelPaymentIntent(id)` - Cancel a PaymentIntent
- `getPaymentIntent(id)` - Retrieve a PaymentIntent

#### Connected Account Methods
- `createConnectedAccount(params)` - Create Stripe Standard connected account
- `retrieveConnectedAccount(id)` - Retrieve account details
- `createConnectedAccountLink(params)` - Create onboarding link

#### Finance Methods
- `retrieveAccountBalance(accountId)` - Get account balance
- `listAccountPayouts(accountId, limit)` - List payouts
- `listAccountTransactions(accountId, limit)` - List transactions
- `createAccountPayout(accountId, params)` - Create payout

#### Webhook Methods
- `verifyWebhookSignature(payload, signature, secret)` - Verify webhook signature (async)

#### Tax Methods
- `calculateTax(params)` - Calculate tax using Stripe Tax API (creates temporary PaymentIntent)
- `calculateTaxSimple(params)` - Placeholder for simpler tax calculation

**Error Handling:**
- Throws `StripeApiError` for API errors with status code, detail, and path
- Handles Workers-specific issues (hanging, crypto compatibility)

**Initialization:**
```typescript
import { getStripeService } from './services/stripe-service';

const stripeService = getStripeService(c.env);
```

---

## Database Schema

### Tables Used

#### `orders`
- Stores order information including payment status
- Fields used:
  - `id` - Order ID (UUID)
  - `stripePaymentIntentId` - Stripe PaymentIntent ID
  - `paymentStatus` - Payment status (`unpaid`, `pending`, `succeeded`, `failed`, `refunded`)
  - `status` - Order status (`pending`, `processing`, `shipped`, `delivered`, `cancelled`, `refunded`)
  - `totalCents` - Order total in cents
  - `stripeFeeCents` - Stripe fee in cents (null if tenant absorbs fee)
  - `taxCents` - Tax amount in cents
  - `tenantId`, `siteId` - Tenant and site references

#### `tenantStripeAccounts`
- Stores Stripe connected account information
- Fields:
  - `id` - Record ID (UUID)
  - `tenantId` - Tenant ID (foreign key)
  - `stripeAccountId` - Stripe account ID
  - `status` - Account status (`pending`, `active`, `limited`, `restricted`, `review`)
  - `capabilities` - JSON object of account capabilities
  - `requirementsCurrentlyDue` - Array of requirement IDs
  - `requirementsDueBy` - Timestamp when requirements are due
  - `requirementsDisabledReason` - Reason account is disabled
  - `lastOnboardingUrl` - Last onboarding link URL
  - `lastOnboardingCreatedAt` - Timestamp of last onboarding link
  - `financeSnapshot` - Cached finance snapshot (JSON)
  - `snapshotUpdatedAt` - Timestamp of last snapshot update
  - `createdAt`, `updatedAt` - Timestamps

#### `processedWebhookEvents`
- Tracks processed Stripe webhook events for idempotency
- Fields:
  - `eventId` - Stripe event ID (primary key)
  - `processedAt` - Timestamp when event was processed

---

## Payment Flow

### Standard Payment Flow

1. **Order Creation** (`/api/orders`)
   - Order created with `paymentStatus: 'unpaid'`
   - PaymentIntent created via StripeService
   - PaymentIntent ID stored in order
   - Inventory deducted (if configured)

2. **Frontend Payment** (Stripe.js)
   - Frontend uses PaymentIntent client secret
   - Customer enters payment details
   - Stripe.js confirms payment

3. **Payment Confirmation** (`POST /api/orders/{id}/payments/confirm`)
   - Frontend calls this endpoint with PaymentIntent ID
   - Verifies PaymentIntent ID matches order
   - Retrieves payment status from Stripe
   - Updates order payment status and order status

4. **Webhook Processing** (`POST /api/webhooks/stripe`)
   - Stripe sends `payment_intent.succeeded` event
   - Webhook handler verifies signature
   - Checks for duplicate events (idempotency)
   - Updates order status and calculates fees
   - Marks event as processed

### Stripe Fee Handling

The system supports two fee models:

1. **Customer Pays Fee**
   - `stripeFeeCents` is set on order creation
   - PaymentIntent amount includes fee
   - Fee is passed through to customer

2. **Tenant Absorbs Fee**
   - `stripeFeeCents` is null on order creation
   - Fee calculated on webhook: `2.9% + $0.30`
   - Fee stored in order for accounting

### Stripe Tax Integration

- Supports Stripe Tax for automatic tax calculation
- If enabled, tax amount is extracted from PaymentIntent
- Tax amount stored in `order.taxCents`
- PaymentIntent amount includes tax automatically

---

## Error Handling

### Payment Errors
- **Payment Intent Mismatch:** Returns 400 with `PAYMENT_INTENT_MISMATCH` code
- **Stripe Not Configured:** Returns 400 with `STRIPE_NOT_CONFIGURED` code
- **Order Not Found:** Returns 404

### Webhook Errors
- **Invalid Signature:** Returns 400
- **Missing Secret:** Returns 500
- **Processing Error:** Returns 500 (allows Stripe retry)

### Finance Errors
- **StripeApiError:** Returns 502 with Stripe error details
- **Access Denied:** Returns 403
- **Account Not Found:** Returns 404

---

## Security Considerations

1. **Webhook Signature Verification**
   - All webhooks verified using Stripe signature
   - Prevents unauthorized webhook calls
   - Uses async verification compatible with Workers

2. **Authentication & Authorization**
   - Finance routes require authentication
   - Only owner/admin roles can access finance endpoints
   - Tenant ID must match authenticated user's tenant

3. **Idempotency**
   - Webhook events tracked to prevent duplicate processing
   - Payment confirmation can be called multiple times safely

4. **Mock Payments**
   - Only available in development or when Stripe not configured
   - Prevents accidental use in production

---

## Testing

### Mock Payments
Use the mock payment endpoint for testing:
```bash
POST /api/orders/{id}/payments/mock
{
  "success": true
}
```

### Webhook Testing
Use Stripe CLI to forward webhooks:
```bash
stripe listen --forward-to localhost:8787/api/webhooks/stripe
```

### Test Cards
Use Stripe test cards:
- Success: `4242 4242 4242 4242`
- Decline: `4000 0000 0000 0002`
- 3D Secure: `4000 0025 0000 3155`

---

## Environment Setup

Required environment variables:

```bash
# Required for production
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Required for onboarding links
STRIPE_ONBOARDING_RETURN_URL=https://example.com/onboarding/return
STRIPE_ONBOARDING_REFRESH_URL=https://example.com/onboarding/refresh

# Optional
ENVIRONMENT=development  # Enables mock payments
```

---

## Integration Points

### With Orders Module
- Reads order data to verify payment intent IDs
- Updates order payment status and order status
- Calculates and stores Stripe fees

### With Inventory Module
- Uses `restoreInventory` helper on refunds
- Inventory deducted on order creation (not payment)

### With Auth Module
- Uses `authMiddleware` for finance routes
- Validates user role and tenant access

### With Database
- Uses Drizzle ORM for database operations
- Stores payment and finance data
- Tracks processed webhook events

---

## Future Enhancements

Potential improvements:
1. Support for multiple payment methods (not just Stripe)
2. Payment method management (save cards, etc.)
3. Subscription/recurring payment support
4. Refund management endpoints
5. Payment analytics and reporting
6. Multi-currency support enhancements
7. Payment method selection UI integration

