# Order & Payment System Implementation Guide

## Overview

This document outlines the complete implementation of the order and payment system for Shop Edge. The system uses a **frontend-only cart** approach (carts stored in browser localStorage) and creates orders directly from cart data when customers checkout.

### Key Design Decisions

- **Frontend-only carts**: Cart data stored in browser localStorage, no backend cart tables
- **Direct order creation**: Orders created directly from frontend cart data (no cart conversion step)
- **Stripe integration**: Payment processing via Stripe PaymentIntents
- **Price locking**: Prices locked at order creation time
- **Minimal tables**: Only 2 new tables needed (`orders` and `order_items`)
- **Security-first pricing**: **All prices are calculated server-side from database values. Frontend never sends prices to prevent manipulation.**

---

## Database Schema

### Orders Table

```sql
CREATE TABLE orders (
  id TEXT PRIMARY KEY,                    -- UUID
  tenant_id TEXT NOT NULL,               -- FK to tenants.id
  site_id TEXT NOT NULL,                 -- FK to sites.id
  user_id TEXT,                          -- FK to users.id (nullable for guest orders)
  order_number TEXT NOT NULL,            -- Human-readable: "ORD-2024-0001"
  status TEXT NOT NULL,                  -- 'pending'|'processing'|'shipped'|'delivered'|'cancelled'|'refunded'
  currency_code TEXT DEFAULT 'USD',      -- Currency code (ISO 4217)
  subtotal_cents INTEGER NOT NULL,       -- Sum of all items
  tax_cents INTEGER DEFAULT 0,           -- Tax amount
  shipping_cents INTEGER DEFAULT 0,      -- Shipping cost
  discount_cents INTEGER DEFAULT 0,      -- Discount amount
  total_cents INTEGER NOT NULL,          -- Final total
  customer_email TEXT NOT NULL,          -- Customer email
  customer_name TEXT NOT NULL,           -- Customer full name
  shipping_address TEXT NOT NULL,        -- JSON: address object
  billing_address TEXT NOT NULL,         -- JSON: address object
  notes TEXT,                            -- Optional order notes
  stripe_payment_intent_id TEXT,         -- Stripe PaymentIntent ID
  payment_status TEXT,                   -- 'pending'|'succeeded'|'failed'|'refunded'
  created_at INTEGER DEFAULT (unixepoch()),
  updated_at INTEGER DEFAULT (unixepoch()),
  cancelled_at INTEGER,                  -- When order was cancelled
  
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  
  -- Constraints
  CHECK (status IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')),
  CHECK (payment_status IS NULL OR payment_status IN ('pending', 'succeeded', 'failed', 'refunded')),
  CHECK (currency_code = 'USD' OR length(currency_code) = 3),
  CHECK (subtotal_cents >= 0),
  CHECK (tax_cents >= 0),
  CHECK (shipping_cents >= 0),
  CHECK (discount_cents >= 0),
  CHECK (total_cents >= 0),
  CHECK (total_cents = subtotal_cents + tax_cents + shipping_cents - discount_cents)
);

-- Indexes
CREATE INDEX orders_tenant_id_idx ON orders(tenant_id);
CREATE INDEX orders_site_id_idx ON orders(site_id);
CREATE INDEX orders_user_id_idx ON orders(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX orders_status_idx ON orders(status);
CREATE INDEX orders_order_number_idx ON orders(order_number);
CREATE INDEX orders_stripe_payment_intent_id_idx ON orders(stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;
CREATE INDEX orders_customer_email_idx ON orders(customer_email);
```

### Order Items Table

```sql
CREATE TABLE order_items (
  id TEXT PRIMARY KEY,                    -- UUID
  order_id TEXT NOT NULL,                -- FK to orders.id
  product_id TEXT NOT NULL,              -- FK to products.id
  variant_id TEXT NOT NULL,              -- FK to product_variants.id
  quantity INTEGER NOT NULL,             -- Quantity ordered
  unit_price_cents INTEGER NOT NULL,     -- Price per unit (locked at order time)
  total_price_cents INTEGER NOT NULL,    -- Total for this line item
  product_title TEXT NOT NULL,           -- Snapshot of product title
  variant_attributes TEXT,               -- JSON: snapshot of variant attributes
  created_at INTEGER DEFAULT (unixepoch()),
  
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
  FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT,
  
  -- Constraints
  CHECK (quantity > 0),
  CHECK (unit_price_cents >= 0),
  CHECK (total_price_cents >= 0),
  CHECK (total_price_cents = quantity * unit_price_cents)
);

-- Indexes
CREATE INDEX order_items_order_id_idx ON order_items(order_id);
CREATE INDEX order_items_product_id_idx ON order_items(product_id);
CREATE INDEX order_items_variant_id_idx ON order_items(variant_id);
```

### Order Number Generation

Order numbers should be unique per tenant and human-readable. Format: `ORD-{YYYY}-{SEQUENCE}`

Example: `ORD-2024-0001`, `ORD-2024-0002`, etc.

Implementation: Query for the highest sequence number for the current year, increment by 1.

---

## Frontend Cart Structure

### Cart Storage (localStorage)

```typescript
interface FrontendCart {
  siteId: string;
  items: CartItem[];
  updatedAt: number;
}

interface CartItem {
  productId: string;        // UUID
  variantId: string;        // UUID
  quantity: number;         // Must be > 0
  // Optional display data (not sent to backend):
  unitPriceCents?: number;  // Display price (for UI only, not sent to backend)
  productTitle?: string;
  variantName?: string;
  imageUrl?: string;
}
```

### Cart Operations

- **Add item**: Add or update quantity if variant already in cart
- **Remove item**: Remove variant from cart
- **Update quantity**: Change quantity for existing item
- **Clear cart**: Remove all items
- **Calculate totals**: Subtotal, tax, shipping, total

---

## API Endpoints

### Base Path: `/api/orders`

### 1. Create Order

**Endpoint**: `POST /api/orders`

**Authentication**: Optional (if user is logged in, `user_id` will be set)

**Request Body**:

```typescript
{
  siteId: string;                    // UUID - Required
  items: Array<{                     // Required - At least 1 item
    productId: string;               // UUID - Required
    variantId: string;               // UUID - Required
    quantity: number;                // Required - Must be > 0
    // NOTE: unitPriceCents is NOT sent - backend fetches from database
  }>;
  customerEmail: string;             // Required - Valid email format
  customerName: string;              // Required - Non-empty string
  shippingAddress: {                 // Required
    street: string;                  // Required
    street2?: string;                // Optional
    city: string;                    // Required
    state: string;                   // Required
    zip: string;                     // Required
    country: string;                 // Required - ISO country code
  };
  billingAddress: {                  // Required
    street: string;                  // Required
    street2?: string;                // Optional
    city: string;                    // Required
    state: string;                   // Required
    zip: string;                     // Required
    country: string;                 // Required - ISO country code
  };
  // Price fields (optional - backend calculates if not provided):
  taxCents?: number;                 // Optional - Backend calculates or accepts
  shippingCents?: number;            // Optional - Backend calculates or accepts
  discountCents?: number;            // Optional - Defaults to 0
  currencyCode?: string;             // Optional - Defaults to "USD"
  notes?: string;                    // Optional
  // NOTE: subtotalCents and totalCents are ALWAYS calculated by backend
}
```

**Example Request**:

```json
{
  "siteId": "550e8400-e29b-41d4-a716-446655440000",
  "items": [
    {
      "productId": "660e8400-e29b-41d4-a716-446655440001",
      "variantId": "770e8400-e29b-41d4-a716-446655440002",
      "quantity": 2
    },
    {
      "productId": "660e8400-e29b-41d4-a716-446655440003",
      "variantId": "770e8400-e29b-41d4-a716-446655440004",
      "quantity": 1
    }
  ],
  "customerEmail": "john.doe@example.com",
  "customerName": "John Doe",
  "shippingAddress": {
    "street": "123 Main Street",
    "street2": "Apt 4B",
    "city": "New York",
    "state": "NY",
    "zip": "10001",
    "country": "US"
  },
  "billingAddress": {
    "street": "123 Main Street",
    "city": "New York",
    "state": "NY",
    "zip": "10001",
    "country": "US"
  },
  "taxCents": 880,
  "shippingCents": 500,
  "discountCents": 0,
  "currencyCode": "USD",
  "notes": "Please leave package at front door"
}
```

**Note**: Prices are NOT sent in the request. The backend will:
1. Fetch current prices from the `product_variants` table
2. Calculate `subtotalCents` from fetched prices
3. Calculate `totalCents` from subtotal + tax + shipping - discount

**Response (201 Created)**:

```json
{
  "order": {
    "id": "880e8400-e29b-41d4-a716-446655440005",
    "tenantId": "990e8400-e29b-41d4-a716-446655440006",
    "siteId": "550e8400-e29b-41d4-a716-446655440000",
    "userId": null,
    "orderNumber": "ORD-2024-0001",
    "status": "pending",
    "currencyCode": "USD",
    "subtotalCents": 10997,
    "taxCents": 880,
    "shippingCents": 500,
    "discountCents": 0,
    "totalCents": 12377,
    "customerEmail": "john.doe@example.com",
    "customerName": "John Doe",
    "shippingAddress": {
      "street": "123 Main Street",
      "street2": "Apt 4B",
      "city": "New York",
      "state": "NY",
      "zip": "10001",
      "country": "US"
    },
    "billingAddress": {
      "street": "123 Main Street",
      "city": "New York",
      "state": "NY",
      "zip": "10001",
      "country": "US"
    },
    "notes": "Please leave package at front door",
    "paymentStatus": null,
    "createdAt": 1705312200,
    "updatedAt": 1705312200
  },
  "paymentIntent": {
    "clientSecret": "pi_xxx_secret_xxx",
    "id": "pi_xxx"
  }
}
```

**Business Logic**:

1. Validate all required fields
2. Validate UUID formats
3. Determine tenantId from siteId (query sites table)
4. **Fetch current prices from database**:
   - For each item, query `product_variants` table to get `price_amount_cents`
   - Verify all products exist, are active (status='active'), and belong to tenant
   - Verify all variants exist and belong to their products
   - Verify all variants belong to tenant and site
5. **Calculate subtotal server-side**:
   - `subtotalCents = sum(quantity × fetched_price) for all items`
6. **Calculate totals**:
   - Use provided `taxCents`, `shippingCents`, `discountCents` (or calculate if not provided)
   - Validate they are >= 0
   - `totalCents = subtotalCents + taxCents + shippingCents - discountCents`
7. Check inventory availability for all items
8. Generate unique order number
9. Create order record (status='pending') with calculated prices
10. Create order_items records with locked prices (using fetched database prices)
11. Create Stripe PaymentIntent with calculated `totalCents`
12. Store `stripe_payment_intent_id` in order
13. Return order + payment client_secret

**Security Note**: All prices are fetched from the database and calculated server-side. The frontend cannot manipulate prices, ensuring customers pay the correct amount.

**Error Responses**:

- `400 Bad Request`: Validation errors
- `404 Not Found`: Product or variant not found
- `400 Bad Request`: Product not active (status != 'active')
- `400 Insufficient Inventory`: Not enough stock available
- `500 Internal Server Error`: Server error or Stripe API error

### 2. Get Order

**Endpoint**: `GET /api/orders/{id}`

**Authentication**: Optional (users can only view their own orders, admins can view all tenant orders)

**Response (200 OK)**:

```json
{
  "order": {
    "id": "880e8400-e29b-41d4-a716-446655440005",
    "tenantId": "990e8400-e29b-41d4-a716-446655440006",
    "siteId": "550e8400-e29b-41d4-a716-446655440000",
    "userId": null,
    "orderNumber": "ORD-2024-0001",
    "status": "processing",
    "currencyCode": "USD",
    "subtotalCents": 10997,
    "taxCents": 880,
    "shippingCents": 500,
    "discountCents": 0,
    "totalCents": 12377,
    "customerEmail": "john.doe@example.com",
    "customerName": "John Doe",
    "shippingAddress": { ... },
    "billingAddress": { ... },
    "notes": "Please leave package at front door",
    "paymentStatus": "succeeded",
    "createdAt": 1705312200,
    "updatedAt": 1705312300
  },
  "items": [
    {
      "id": "aa0e8400-e29b-41d4-a716-446655440007",
      "orderId": "880e8400-e29b-41d4-a716-446655440005",
      "productId": "660e8400-e29b-41d4-a716-446655440001",
      "variantId": "770e8400-e29b-41d4-a716-446655440002",
      "quantity": 2,
      "unitPriceCents": 2999,
      "totalPriceCents": 5998,
      "productTitle": "Widget A",
      "variantAttributes": { "size": "Large", "color": "Blue" }
    },
    {
      "id": "bb0e8400-e29b-41d4-a716-446655440008",
      "orderId": "880e8400-e29b-41d4-a716-446655440005",
      "productId": "660e8400-e29b-41d4-a716-446655440003",
      "variantId": "770e8400-e29b-41d4-a716-446655440004",
      "quantity": 1,
      "unitPriceCents": 4999,
      "totalPriceCents": 4999,
      "productTitle": "Widget B",
      "variantAttributes": { "size": "Medium", "color": "Red" }
    }
  ]
}
```

### 3. List Orders

**Endpoint**: `GET /api/orders`

**Authentication**: Required

**Query Parameters**:

- `siteId` (optional): Filter by site
- `status` (optional): Filter by status
- `limit` (optional): Number of results (default: 50, max: 100)
- `offset` (optional): Pagination offset (default: 0)

**Response (200 OK)**:

```json
{
  "orders": [
    {
      "id": "880e8400-e29b-41d4-a716-446655440005",
      "orderNumber": "ORD-2024-0001",
      "status": "processing",
      "totalCents": 12377,
      "customerEmail": "john.doe@example.com",
      "customerName": "John Doe",
      "paymentStatus": "succeeded",
      "createdAt": 1705312200
    }
  ],
  "total": 1,
  "limit": 50,
  "offset": 0
}
```

**Authorization**:
- Regular users: Can only see their own orders (filtered by `user_id`)
- Admin/Owner: Can see all orders for their tenant

### 4. Update Order Status

**Endpoint**: `PUT /api/orders/{id}/status`

**Authentication**: Required (Admin/Owner only)

**Request Body**:

```json
{
  "status": "processing",
  "notes": "Order is being prepared for shipment"
}
```

**Response (200 OK)**:

```json
{
  "order": {
    "id": "880e8400-e29b-41d4-a716-446655440005",
    "status": "processing",
    "updatedAt": 1705312400
  }
}
```

### 5. Cancel Order

**Endpoint**: `POST /api/orders/{id}/cancel`

**Authentication**: Required

**Request Body**:

```json
{
  "reason": "Customer requested cancellation"
}
```

**Response (200 OK)**:

```json
{
  "order": {
    "id": "880e8400-e29b-41d4-a716-446655440005",
    "status": "cancelled",
    "cancelledAt": 1705312500
  }
}
```

**Business Logic**:
- Only orders with status 'pending' or 'processing' can be cancelled
- If payment succeeded, initiate refund via Stripe
- Update inventory if items were reserved

---

## Payment Integration (Stripe)

### Base Path: `/api/orders/{orderId}/payments`

### 1. Confirm Payment

**Endpoint**: `POST /api/orders/{orderId}/payments/confirm`

**Authentication**: Optional

**Request Body**:

```json
{
  "paymentIntentId": "pi_xxx"
}
```

**Response (200 OK)**:

```json
{
  "order": {
    "id": "880e8400-e29b-41d4-a716-446655440005",
    "status": "processing",
    "paymentStatus": "succeeded"
  }
}
```

**Note**: This endpoint is called after frontend confirms payment with Stripe.js. The actual payment confirmation happens on the frontend using Stripe.js, then this endpoint updates the order status.

### 2. Stripe Webhook Handler

**Endpoint**: `POST /api/webhooks/stripe`

**Authentication**: None (uses Stripe webhook signature verification)

**Webhook Events to Handle**:

1. **`payment_intent.succeeded`**:
   - Update order `payment_status` to 'succeeded'
   - Update order `status` to 'processing'
   - Decrease inventory quantities
   - Send order confirmation email (future)

2. **`payment_intent.payment_failed`**:
   - Update order `payment_status` to 'failed'
   - Keep order `status` as 'pending' (allow retry)

3. **`charge.refunded`**:
   - Update order `payment_status` to 'refunded'
   - Update order `status` to 'refunded'
   - Restore inventory quantities

4. **`payment_intent.canceled`**:
   - Update order `payment_status` to 'failed'
   - Keep order `status` as 'pending'

**Webhook Security**:
- Verify Stripe webhook signature
- Use idempotency keys to prevent duplicate processing
- Validate webhook amount matches order amount

---

## Order Creation Flow

### Complete Flow Diagram

```
1. Customer adds items to cart (frontend localStorage)
   ↓
2. Customer clicks "Checkout"
   ↓
3. Frontend collects shipping/billing information
   ↓
4. POST /api/orders with cart data + customer info (NO PRICES SENT)
   ↓
5. Backend fetches current prices from database:
   - Query product_variants for each item
   - Verify products exist, are active, belong to tenant
   - Verify variants exist and belong to products
   ↓
6. Backend calculates totals server-side:
   - Calculate subtotal from fetched prices
   - Calculate total (subtotal + tax + shipping - discount)
   ↓
7. Backend validates:
   - Inventory available for all items
   - All products/variants valid
   ↓
8. Backend creates order (status='pending') with calculated prices
   ↓
9. Backend creates order_items (prices locked from database)
   ↓
10. Backend creates Stripe PaymentIntent with calculated total
   ↓
11. Backend returns order + paymentIntent.clientSecret
   ↓
12. Frontend uses Stripe.js to confirm payment
   ↓
13. Stripe processes payment
   ↓
14. Stripe webhook: payment_intent.succeeded
   ↓
15. Backend updates order:
    - payment_status = 'succeeded'
    - status = 'processing'
    - Decrease inventory
   ↓
16. Order is ready for fulfillment
```

---

## Validation Rules

### Order Creation Validation

1. **Required Fields**: All required fields must be present
2. **UUID Format**: `siteId`, `productId`, `variantId` must be valid UUIDs
3. **Items Array**: 
   - Must not be empty
   - Each item must have valid `productId`, `variantId`, `quantity > 0`
   - **NO price fields in request** - backend fetches from database
4. **Products**: 
   - All products must exist
   - All products must be active (status='active')
   - All products must belong to the tenant
5. **Variants**: 
   - All variants must exist
   - All variants must belong to their respective products
   - All variants must belong to tenant and site
6. **Price Fetching & Calculation**:
   - Backend fetches `price_amount_cents` from `product_variants` table
   - Backend calculates `subtotalCents` from fetched prices: `sum(quantity × fetched_price)`
   - Backend calculates `totalCents` from: `subtotalCents + taxCents + shippingCents - discountCents`
   - Prices are locked in `order_items` using database values
7. **Inventory**: 
   - Sufficient inventory must be available for all items
   - Check `inventory.quantity >= requested quantity`
8. **Email**: Must be valid email format
9. **Addresses**: All required address fields must be present
10. **Tax/Shipping/Discount**:
    - If provided, must be >= 0
    - If not provided, backend can calculate or default to 0
    - Future: Backend can calculate tax/shipping based on address and items

### Security: Price Calculation

**CRITICAL**: All prices are calculated server-side from database values. This prevents price manipulation attacks where a malicious user could modify prices in the frontend request.

- **No price fields in request**: Frontend only sends `productId`, `variantId`, `quantity`
- **Database as source of truth**: Prices are fetched from `product_variants.price_amount_cents`
- **Server-side calculation**: Subtotal and total are calculated on the backend
- **Price locking**: Prices are locked in `order_items` table at order creation time

---

## Error Handling

### Error Response Format

```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "details": {
    "field": "Specific field error"
  }
}
```

### Common Error Codes

- `VALIDATION_ERROR`: Request validation failed
- `PRODUCT_NOT_FOUND`: Product doesn't exist
- `PRODUCT_NOT_ACTIVE`: Product exists but is not active (status != 'active')
- `VARIANT_NOT_FOUND`: Variant doesn't exist
- `VARIANT_NOT_BELONGS_TO_PRODUCT`: Variant doesn't belong to the specified product
- `INSUFFICIENT_INVENTORY`: Not enough stock available
- `PRICE_FETCH_ERROR`: Failed to fetch product prices from database (shouldn't happen, but handle gracefully)
- `ORDER_NOT_FOUND`: Order doesn't exist
- `UNAUTHORIZED`: User doesn't have permission
- `PAYMENT_FAILED`: Payment processing failed
- `STRIPE_ERROR`: Stripe API error

### Example Error Responses

**400 Bad Request - Validation Error**:
```json
{
  "error": "Validation failed",
  "code": "VALIDATION_ERROR",
  "details": {
    "items": ["Items array cannot be empty"],
    "customerEmail": ["Invalid email format"],
    "taxCents": ["Tax amount must be >= 0"]
  }
}
```

**400 Bad Request - Product Not Active**:
```json
{
  "error": "Product is not active",
  "code": "PRODUCT_NOT_ACTIVE",
  "details": {
    "productId": "660e8400-e29b-41d4-a716-446655440001",
    "status": "draft"
  }
}
```

**400 Bad Request - Insufficient Inventory**:
```json
{
  "error": "Insufficient inventory",
  "code": "INSUFFICIENT_INVENTORY",
  "details": {
    "variantId": "770e8400-e29b-41d4-a716-446655440002",
    "requested": 2,
    "available": 1
  }
}
```

**404 Not Found**:
```json
{
  "error": "Product or variant not found",
  "code": "PRODUCT_NOT_FOUND",
  "details": {
    "productId": "660e8400-e29b-41d4-a716-446655440001"
  }
}
```

---

## Implementation Checklist

### Phase 1: Database Setup

- [ ] Create database migration for `orders` table
- [ ] Create database migration for `order_items` table
- [ ] Add indexes for performance
- [ ] Test database constraints

### Phase 2: Backend - Order System

- [ ] Create Drizzle schema definitions for `orders` and `order_items`
- [ ] Create `/src/orders/index.ts` router
- [ ] Create `/src/orders/routes/orders.ts` with route definitions
- [ ] Implement `POST /api/orders` endpoint
- [ ] Implement `GET /api/orders/{id}` endpoint
- [ ] Implement `GET /api/orders` endpoint (list)
- [ ] Implement `PUT /api/orders/{id}/status` endpoint
- [ ] Implement `POST /api/orders/{id}/cancel` endpoint
- [ ] Add order number generation logic
- [ ] Add validation helpers
- [ ] Add inventory checking logic
- [ ] Add price fetching logic (from database)
- [ ] Add price calculation logic (server-side)
- [ ] Add tenant isolation checks
- [ ] Add authorization checks

### Phase 3: Backend - Payment Integration

- [ ] Install Stripe SDK: `npm install stripe`
- [ ] Add Stripe environment variables to `wrangler.toml`
- [ ] Create `/src/payments/services/stripe-service.ts`
- [ ] Create `/src/payments/routes/payments.ts`
- [ ] Implement `POST /api/orders/{orderId}/payments/confirm` endpoint
- [ ] Create `/src/payments/routes/webhooks.ts`
- [ ] Implement `POST /api/webhooks/stripe` endpoint
- [ ] Add webhook signature verification
- [ ] Handle `payment_intent.succeeded` event
- [ ] Handle `payment_intent.payment_failed` event
- [ ] Handle `charge.refunded` event
- [ ] Handle `payment_intent.canceled` event
- [ ] Add idempotency handling for webhooks
- [ ] Add inventory update on payment success

### Phase 4: Frontend Integration

- [ ] Create cart state management (localStorage)
- [ ] Implement add/remove/update cart items
- [ ] Implement cart total calculations
- [ ] Create checkout form component
- [ ] Implement order creation API call
- [ ] Install Stripe.js: `npm install @stripe/stripe-js`
- [ ] Integrate Stripe Elements for payment form
- [ ] Implement payment confirmation flow
- [ ] Create order confirmation page
- [ ] Add error handling and user feedback

### Phase 5: Testing

- [ ] Unit tests for order creation logic
- [ ] Unit tests for validation logic
- [ ] Unit tests for price calculations
- [ ] Integration tests for order endpoints
- [ ] Integration tests for payment flow
- [ ] Test Stripe webhook handling (use Stripe CLI)
- [ ] Test inventory updates
- [ ] Test error scenarios
- [ ] End-to-end checkout flow test

### Phase 6: Documentation & Deployment

- [ ] Update API documentation
- [ ] Add order system to main README
- [ ] Document Stripe webhook setup
- [ ] Set up Stripe webhook endpoint in Stripe dashboard
- [ ] Test in production environment
- [ ] Monitor order creation and payment processing

---

## Environment Variables

Add to `wrangler.toml`:

```toml
[vars]
STRIPE_SECRET_KEY = "sk_test_xxx"  # Stripe secret key
STRIPE_PUBLISHABLE_KEY = "pk_test_xxx"  # For frontend (not in wrangler.toml)
STRIPE_WEBHOOK_SECRET = "whsec_xxx"  # Webhook signing secret
```

**Note**: Use different keys for development and production.

---

## Stripe Setup

### 1. Create Stripe Account

1. Sign up at https://stripe.com
2. Get API keys from dashboard
3. Set up webhook endpoint

### 2. Webhook Configuration

1. In Stripe Dashboard → Developers → Webhooks
2. Add endpoint: `https://your-domain.com/api/webhooks/stripe`
3. Select events to listen to:
   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`
   - `charge.refunded`
   - `payment_intent.canceled`
4. Copy webhook signing secret

### 3. Testing with Stripe CLI

```bash
# Install Stripe CLI
brew install stripe/stripe-cli/stripe

# Login
stripe login

# Forward webhooks to local server
stripe listen --forward-to localhost:8787/api/webhooks/stripe

# Trigger test events
stripe trigger payment_intent.succeeded
```

---

## Security Considerations

1. **Webhook Verification**: Always verify Stripe webhook signatures
2. **Price Security (CRITICAL)**: 
   - **Never accept prices from frontend** - always fetch from database
   - Calculate all totals server-side from database prices
   - Lock prices in order_items table at order creation
   - This prevents price manipulation attacks
3. **Inventory Checks**: Always check inventory before creating order
4. **Tenant Isolation**: Ensure users can only access their tenant's orders
5. **Authorization**: Implement proper role-based access control
6. **Idempotency**: Handle duplicate webhook events
7. **Input Validation**: Validate all input data (UUIDs, quantities, etc.)
8. **SQL Injection**: Use parameterized queries (Drizzle handles this)
9. **Rate Limiting**: Consider rate limiting on order creation endpoint
10. **Transaction Safety**: Use database transactions for order creation (order + order_items)

---

## Future Enhancements

- [ ] Order status history tracking
- [ ] Email notifications (order confirmation, shipping updates)
- [ ] Order search and filtering
- [ ] Order export (CSV, PDF)
- [ ] Refund processing UI
- [ ] Order analytics dashboard
- [ ] Abandoned cart recovery (if adding backend carts)
- [ ] Multi-currency support
- [ ] Tax calculation service integration
- [ ] Shipping label generation
- [ ] Order fulfillment workflow

---

## Notes

- **Price Locking**: Prices are locked when order is created, not when payment is processed. Prices are fetched from the database at order creation time.
- **Price Security**: Frontend never sends prices. All prices are fetched from the `product_variants` table and calculated server-side.
- **Inventory**: Inventory can be decreased on order creation (reserve) or on payment success (recommended)
- **Guest Orders**: Orders can be created without user authentication (guest checkout)
- **Order Numbers**: Order numbers are unique per tenant, not globally
- **Address Storage**: Addresses are stored as JSON for flexibility
- **Payment Status**: Payment status is separate from order status to handle edge cases
- **Tax/Shipping Calculation**: Currently accepts tax/shipping from frontend. Future enhancement: calculate server-side based on address and items.

---

## Support

For questions or issues, refer to:
- Main API Documentation: `API_DOCUMENTATION.md`
- Database Schema: `src/db/DB_README.md`
- Authentication: `src/auth/AUTHENTICATION_IMPLEMENTATION.md`

