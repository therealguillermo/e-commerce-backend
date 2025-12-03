# Orders Module

The Orders module handles the complete order lifecycle for the e-commerce platform, including order creation, validation, inventory management, tax calculation, payment processing, and order status management.

## Overview

This module provides a comprehensive order management system that:
- Creates orders from cart items with server-side price validation
- Manages inventory deduction and restoration
- Calculates taxes using Stripe Tax API (preferred) or manual calculation
- Integrates with Stripe for payment processing
- Handles order status updates and cancellations
- Enforces tenant isolation and role-based access control

## Directory Structure

```
src/orders/
├── index.ts                    # Module exports
├── routes/
│   └── orders.ts              # Main route handlers (OpenAPI endpoints)
└── helpers/
    ├── order-helpers.ts       # Core order logic (validation, totals, order numbers)
    ├── inventory-helpers.ts   # Inventory deduction and restoration
    └── tax-helpers.ts         # Tax calculation and Stripe fee handling
```

## API Endpoints

All endpoints are mounted at `/api/orders` and require authentication unless otherwise specified.

### POST `/api/orders`

**Summary**: Create a new order from cart items

**Description**: Creates an order with server-side price validation, inventory checking, tax calculation, and optional Stripe PaymentIntent creation. All prices are fetched from the database to prevent client-side manipulation.

**Authentication**: Optional (guest checkout supported)

**Request Body**:
```typescript
{
  siteId: string (UUID),                    // Required
  items: Array<{                            // Required, min 1 item
    productId: string (UUID),
    quantity: number (positive integer)
  }>,
  customerEmail: string (email),            // Required
  customerName: string (min 1 char),        // Required
  shippingAddress: Address,                 // Required
  billingAddress: Address,                  // Required
  taxCents?: number (int, >= 0),           // Optional - backend calculates
  shippingCents?: number (int, >= 0),      // Optional, defaults to 0
  discountCents?: number (int, >= 0),      // Optional, defaults to 0
  currencyCode?: string (3 chars),         // Optional, defaults to 'USD'
  notes?: string                           // Optional
}
```

**Address Schema**:
```typescript
{
  street: string,
  street2?: string,
  city: string,
  state: string,
  zip: string,
  country: string
}
```

**Response** (201 Created):
```typescript
{
  order: Order,                             // Created order object
  paymentIntent?: PaymentIntent,           // Stripe PaymentIntent (if Stripe configured)
  paymentTotalCents: number                // Final payment amount (includes fee if customer pays)
}
```

**Error Responses**:
- `400 Bad Request`: Validation failed, insufficient inventory, or invalid data
- `404 Not Found`: Site or product not found
- `500 Internal Server Error`: Server error

**Process Flow**:
1. Validates site exists and gets tenant ID
2. Optionally authenticates user (guest checkout allowed)
3. Validates all products exist, are active, and belong to the site
4. Fetches current prices from database (prevents price manipulation)
5. Checks inventory availability (skips if unlimited or no inventory record)
6. Calculates subtotal from fetched prices
7. Calculates tax (Stripe Tax API preferred, manual fallback)
8. Calculates Stripe fee if customer pays (only on base amount, not tax)
9. Generates unique order number (format: `ORD-YYYY-####`)
10. Creates order and order items records
11. Deducts inventory immediately
12. Creates Stripe PaymentIntent if Stripe is configured
13. Returns order with payment information

### GET `/api/orders/{id}`

**Summary**: Get a single order by ID

**Description**: Retrieves order details with all order items. Users can only view their own orders unless they are admins/owners.

**Authentication**: Required

**URL Parameters**:
- `id`: string (UUID) - Order ID

**Response** (200 OK):
```typescript
{
  order: Order,
  items: Array<OrderItem>
}
```

**Error Responses**:
- `401 Unauthorized`: Authentication required
- `403 Forbidden`: Access denied (not your order or wrong tenant)
- `404 Not Found`: Order not found

**Authorization Rules**:
- Regular users: Can only view their own orders
- Admins/Owners: Can view all orders for their tenant

### GET `/api/orders`

**Summary**: List orders with filtering

**Description**: Lists orders for the authenticated user with optional filtering by site and status.

**Authentication**: Required

**Query Parameters**:
- `siteId?: string (UUID)` - Filter by site
- `status?: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'` - Filter by status
- `limit?: number` - Results per page (default: 50, max: 100)
- `offset?: number` - Pagination offset (default: 0)

**Response** (200 OK):
```typescript
{
  orders: Array<Order>,
  total: number,              // Total count matching filters
  limit: number,
  offset: number
}
```

**Authorization Rules**:
- Regular users: See only their own orders
- Admins/Owners: See all tenant orders

### PUT `/api/orders/{id}/status`

**Summary**: Update order status

**Description**: Updates the status of an order. Only admins and owners can update order status.

**Authentication**: Required (Admin/Owner only)

**URL Parameters**:
- `id`: string (UUID) - Order ID

**Request Body**:
```typescript
{
  status: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded',
  notes?: string              // Optional status notes
}
```

**Response** (200 OK):
```typescript
{
  order: Order                // Updated order
}
```

**Error Responses**:
- `403 Forbidden`: Insufficient permissions
- `404 Not Found`: Order not found

### POST `/api/orders/{id}/cancel`

**Summary**: Cancel an order

**Description**: Cancels an order. Only pending or processing orders can be cancelled. If payment succeeded, initiates refund via Stripe and restores inventory.

**Authentication**: Required

**URL Parameters**:
- `id`: string (UUID) - Order ID

**Request Body**:
```typescript
{
  reason?: string             // Optional cancellation reason
}
```

**Response** (200 OK):
```typescript
{
  order: Order                // Cancelled order
}
```

**Error Responses**:
- `400 Bad Request`: Order cannot be cancelled (wrong status)
- `403 Forbidden`: Access denied
- `404 Not Found`: Order not found

**Cancellation Process**:
1. Validates order can be cancelled (status must be 'pending' or 'processing')
2. If payment succeeded, refunds via Stripe
3. Restores inventory quantities
4. Updates order status to 'cancelled'
5. Sets `cancelledAt` timestamp

## Data Models

### Order

```typescript
{
  id: string (UUID),                    // Primary key
  tenantId: string (UUID),              // Tenant ownership
  siteId: string (UUID),                // Site ownership
  userId: string (UUID) | null,         // User (null for guest orders)
  orderNumber: string,                  // Human-readable: "ORD-2024-0001"
  status: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded',
  currencyCode: string (3 chars),       // Default: 'USD'
  subtotalCents: number (>= 0),         // Sum of all items
  taxCents: number (>= 0),              // Tax amount
  shippingCents: number (>= 0),         // Shipping cost
  discountCents: number (>= 0),         // Discount amount
  totalCents: number (>= 0),            // Final total (subtotal + tax + shipping - discount)
  customerEmail: string (email),
  customerName: string,
  shippingAddress: Address (JSON),
  billingAddress: Address (JSON),
  notes: string | null,
  stripePaymentIntentId: string | null, // Stripe PaymentIntent ID
  paymentStatus: 'unpaid' | 'pending' | 'succeeded' | 'failed' | 'refunded' | null,
  stripeFeeCents: number (>= 0) | null, // Stripe fee (if customer pays or tracked)
  createdAt: number (Unix timestamp),
  updatedAt: number (Unix timestamp),
  cancelledAt: number (Unix timestamp) | null
}
```

### OrderItem

```typescript
{
  id: string (UUID),                    // Primary key
  orderId: string (UUID),               // Foreign key to orders
  productId: string (UUID),             // Foreign key to products
  quantity: number (> 0),
  unitPriceCents: number (>= 0),        // Price snapshot at order time
  totalPriceCents: number (>= 0),       // quantity * unitPriceCents
  productTitle: string,                  // Product title snapshot at order time
  createdAt: number (Unix timestamp)
}
```

**Note**: Prices in `orderItems` are immutable snapshots from order creation time to prevent historical order changes.

## Helper Functions

### Order Helpers (`helpers/order-helpers.ts`)

#### `generateOrderNumber(tenantId, db)`
Generates a unique order number for a tenant in the format `ORD-YYYY-####` (e.g., `ORD-2024-0001`). Sequence increments per year.

#### `validateOrderItems(items, tenantId, siteId, db)`
Validates order items by:
- Checking all products exist
- Verifying products belong to tenant and site
- Ensuring products are active
- Confirming prices are set
- Returns fetched prices and product data

#### `checkInventory(items, tenantId, siteId, db)`
Checks inventory availability:
- Skips products with unlimited inventory (-1)
- Skips products with no inventory record (inventory is optional)
- Validates sufficient quantity for tracked inventory

#### `calculateOrderTotals(items, taxCents, shippingCents, discountCents)`
Calculates order totals:
- Subtotal: sum of (quantity × unitPrice) for all items
- Total: subtotal + tax + shipping - discount

#### `getTenantIdFromSite(siteId, db)`
Resolves tenant ID from site ID for tenant isolation.

### Inventory Helpers (`helpers/inventory-helpers.ts`)

#### `deductInventoryOnOrder(items, tenantId, siteId, db)`
Deducts inventory immediately when order is created:
- Skips unlimited inventory (-1)
- Skips products with no inventory record
- Updates inventory quantities atomically

#### `restoreInventory(orderId, tenantId, siteId, db)`
Restores inventory when order is cancelled:
- Adds quantities back to inventory
- Creates inventory records if they don't exist
- Skips unlimited inventory

#### `decreaseInventory(orderId, tenantId, siteId, db)` (Legacy)
Legacy function for deducting inventory on payment success. Now inventory is deducted on order creation.

### Tax Helpers (`helpers/tax-helpers.ts`)

#### `getTenantTaxSettings(db, tenantId, env)`
Retrieves tenant tax settings:
- Returns enabled states and tax calculation method
- Defaults to Stripe Tax if Stripe is configured, otherwise manual
- Falls back to manual if Stripe Tax requested but not available

#### `calculateSalesTax(subtotalCents, shippingAddress, tenantId, db, currencyCode, env)`
Calculates sales tax:
- **Stripe Tax** (preferred): Returns 0 (tax calculated by Stripe on PaymentIntent)
- **Manual**: Uses simplified US state tax rates
- Returns 0 if state not enabled or non-US address

#### `getTenantPaymentSettings(db, tenantId)`
Retrieves tenant payment settings:
- Returns Stripe fee handling preference
- Defaults to 'tenant_absorbs'

#### `calculateStripeFeeWithCustomerPays(orderTotalCents)`
Calculates Stripe fee when customer pays:
- Accounts for circular dependency (fee calculated on payment amount)
- Formula: `paymentAmount = (orderTotal + 30) / (1 - 0.029)`
- Returns fee amount and final payment amount

#### `calculateStripeFee(amountCents)`
Standard Stripe fee calculation (2.9% + $0.30):
- Used when tenant absorbs fees
- Formula: `(amount × 0.029) + 30`

## Tax Calculation

The module supports two tax calculation methods:

### Stripe Tax API (Preferred)

**Benefits**:
- Keeps fees off tax (correct behavior)
- More accurate tax calculation (handles local taxes)
- Automatic tax reporting
- Handles international tax rules

**How it works**:
1. PaymentIntent is created with `automaticTax.enabled: true`
2. Stripe calculates tax based on shipping address
3. Tax amount is added to PaymentIntent automatically
4. Tax amount is updated in order via webhook when payment succeeds

**Configuration**:
- Requires `STRIPE_SECRET_KEY` environment variable
- Requires Stripe Tax enabled in Stripe Dashboard
- Tenant must have `taxCalculationMethod: 'stripe_tax'` in `tenantTaxSettings`

### Manual Tax Calculation (Fallback)

**Limitations**:
- Simplified state-level rates only (no county/city taxes)
- US-only
- Requires careful fee calculation to avoid fees on tax
- No automatic tax reporting

**How it works**:
1. Uses simplified US state tax rates
2. Calculates tax on subtotal only
3. Stripe fee is calculated on base amount (subtotal + shipping - discount), not including tax

**Configuration**:
- Tenant must have `taxCalculationMethod: 'manual'` in `tenantTaxSettings`
- Can specify enabled states (empty array = all US states enabled)

## Payment Processing

### Stripe Integration

The module integrates with Stripe for payment processing:

1. **PaymentIntent Creation**: Created automatically when order is created (if Stripe configured)
2. **Payment Status**: Tracked via `paymentStatus` field
3. **Stripe Fee Handling**:
   - **Customer Pays**: Fee added to payment amount, calculated on base amount only (not tax)
   - **Tenant Absorbs**: Fee tracked in `stripeFeeCents` (populated via webhook)

### Payment Flow

1. Order created with `paymentStatus: 'unpaid'`
2. PaymentIntent created (if Stripe configured) → `paymentStatus: 'pending'`
3. Customer completes payment → Webhook updates `paymentStatus: 'succeeded'`
4. On cancellation with payment → Refund initiated, `paymentStatus: 'refunded'`

## Dependencies

### Internal Dependencies

- **Database** (`src/lib/database/db`): Database connection and queries
- **Schema** (`src/db/schema`): Database schema definitions
  - `orders` table
  - `orderItems` table
  - `products` table
  - `inventory` table
  - `sites` table
  - `tenantTaxSettings` table
  - `tenantPaymentSettings` table
- **Validation** (`src/lib/validation/schemas`): Zod schemas for request/response validation
- **Auth** (`src/auth/helpers/auth-helper`): Authentication and authorization
- **Payments** (`src/payments/services/stripe-service`): Stripe service integration

### External Dependencies

- **@hono/zod-openapi**: OpenAPI route definitions
- **drizzle-orm**: Database ORM
- **zod**: Schema validation
- **Stripe API**: Payment processing and tax calculation

## Environment Variables

- `STRIPE_SECRET_KEY`: Stripe secret key for payment processing (optional, but required for Stripe Tax)

## Database Tables Used

### Primary Tables

- **orders**: Main order records
- **orderItems**: Line items within orders (price snapshots)

### Reference Tables

- **products**: Product information and prices
- **inventory**: Inventory quantities
- **sites**: Site-to-tenant mapping
- **tenantTaxSettings**: Tax calculation preferences
- **tenantPaymentSettings**: Payment fee handling preferences

## Security Considerations

1. **Tenant Isolation**: All queries filter by `tenantId` to ensure data isolation
2. **Price Validation**: Prices are always fetched from database, never trusted from client
3. **Authorization**: Role-based access control (users see only their orders, admins see all tenant orders)
4. **Inventory Checks**: Inventory is validated before order creation
5. **Guest Orders**: Guest checkout supported with optional user authentication

## Error Handling

The module provides detailed error responses:

- **Validation Errors**: Returns specific validation failures
- **Inventory Errors**: Lists products with insufficient inventory
- **Authorization Errors**: Clear access denied messages
- **Stripe Errors**: Gracefully handles Stripe API failures (order still created)

## Order Number Format

Order numbers follow the format: `ORD-YYYY-####`

- `ORD`: Fixed prefix
- `YYYY`: Current year
- `####`: 4-digit sequence number (zero-padded, e.g., 0001, 0002)

Example: `ORD-2024-0001`, `ORD-2024-0002`

Order numbers are unique per tenant and reset sequence each year.

## Notes

- **Price Locking**: Order item prices are snapshots from order creation time to prevent historical changes
- **Inventory Deduction**: Inventory is deducted immediately on order creation, not on payment success
- **Tax Calculation**: Stripe Tax is preferred over manual calculation for accuracy and fee handling
- **Stripe Fee**: When customer pays fee, it's calculated on base amount only (not tax) to keep costs lower
- **Guest Orders**: Orders can be created without authentication (`userId` is nullable)
- **Payment Intent**: PaymentIntent creation is optional - orders can be created without Stripe integration

