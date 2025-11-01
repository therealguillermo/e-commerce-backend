# Cart System Specification

## Overview
This document outlines the design and implementation of a shopping cart system for the Shop Edge multi-tenant e-commerce platform. The cart system supports both authenticated users and anonymous users, with automatic cleanup of temporary carts.

## Database Schema

### Cart Table
```sql
CREATE TABLE carts (
  id TEXT PRIMARY KEY,                    -- UUID
  tenant_id TEXT NOT NULL,               -- FK to tenants.id
  site_id TEXT NOT NULL,                 -- FK to sites.id  
  user_id TEXT,                          -- FK to users.id (nullable for anonymous)
  session_id TEXT,                       -- Session identifier for anonymous users
  status TEXT NOT NULL,                  -- 'active'|'abandoned'|'converted'
  currency_code TEXT DEFAULT 'USD',     -- Cart currency
  total_amount_cents INTEGER DEFAULT 0, -- Total cart value in cents
  item_count INTEGER DEFAULT 0,         -- Number of items in cart
  expires_at INTEGER,                    -- Unix timestamp for anonymous cart expiry
  created_at INTEGER DEFAULT (unixepoch()),
  updated_at INTEGER DEFAULT (unixepoch()),
  converted_at INTEGER,                  -- When cart was converted to order
  
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  
  -- Constraints
  CHECK (status IN ('active', 'abandoned', 'converted')),
  CHECK (currency_code = 'USD' OR length(currency_code) = 3),
  CHECK (total_amount_cents >= 0),
  CHECK (item_count >= 0),
  CHECK (expires_at IS NULL OR expires_at > created_at),
  CHECK (converted_at IS NULL OR converted_at >= created_at)
);

-- Indexes
CREATE UNIQUE INDEX carts_tenant_site_user_unique ON carts(tenant_id, site_id, user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX carts_tenant_site_session_unique ON carts(tenant_id, site_id, session_id) WHERE session_id IS NOT NULL;
CREATE INDEX carts_expires_at_idx ON carts(expires_at) WHERE expires_at IS NOT NULL;
```

### Cart Items Table
```sql
CREATE TABLE cart_items (
  id TEXT PRIMARY KEY,                    -- UUID
  cart_id TEXT NOT NULL,                  -- FK to carts.id
  product_id TEXT NOT NULL,              -- FK to products.id
  variant_id TEXT NOT NULL,              -- FK to product_variants.id
  quantity INTEGER NOT NULL,             -- Quantity of this item
  unit_price_cents INTEGER NOT NULL,     -- Price per unit at time of addition
  total_price_cents INTEGER NOT NULL,    -- Total price for this line item
  created_at INTEGER DEFAULT (unixepoch()),
  updated_at INTEGER DEFAULT (unixepoch()),
  
  FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE,
  
  -- Constraints
  CHECK (quantity > 0),
  CHECK (unit_price_cents >= 0),
  CHECK (total_price_cents >= 0),
  CHECK (total_price_cents = quantity * unit_price_cents)
);

-- Indexes
CREATE UNIQUE INDEX cart_items_cart_variant_unique ON cart_items(cart_id, variant_id);
CREATE INDEX cart_items_cart_id_idx ON cart_items(cart_id);
```

## API Endpoints

### Base Path: `/api/carts`

#### 1. Create Cart
- **Method**: `POST /api/carts`
- **Authentication**: Optional (for anonymous users)
- **Request Body**:
  ```json
  {
    "siteId": "uuid",
    "sessionId": "string" // Required for anonymous users
  }
  ```
- **Response**: Cart object with items array
- **Business Logic**:
  - If authenticated: Create cart linked to user
  - If anonymous: Create cart with sessionId and 7-day expiry
  - Return existing active cart if one exists for user/session

#### 2. Get Cart
- **Method**: `GET /api/carts/{cartId}`
- **Authentication**: Optional
- **Response**: Cart object with items array
- **Business Logic**:
  - Return cart if user owns it or it's anonymous with matching sessionId
  - Include product details, variant details, and pricing

#### 3. Get User's Active Cart
- **Method**: `GET /api/carts/active`
- **Authentication**: Optional
- **Query Parameters**: `siteId` (required)
- **Response**: Cart object or null
- **Business Logic**:
  - For authenticated users: Return their active cart for the site
  - For anonymous users: Return cart matching sessionId and siteId

#### 4. Add Item to Cart
- **Method**: `POST /api/carts/{cartId}/items`
- **Authentication**: Optional
- **Request Body**:
  ```json
  {
    "productId": "uuid",
    "variantId": "uuid", 
    "quantity": 1
  }
  ```
- **Response**: Updated cart object
- **Business Logic**:
  - Validate product/variant exists and is active
  - Check inventory availability
  - If item exists in cart, update quantity
  - If new item, add to cart
  - Recalculate cart totals

#### 5. Update Cart Item
- **Method**: `PUT /api/carts/{cartId}/items/{itemId}`
- **Authentication**: Optional
- **Request Body**:
  ```json
  {
    "quantity": 2
  }
  ```
- **Response**: Updated cart object
- **Business Logic**:
  - Update item quantity
  - If quantity = 0, remove item
  - Recalculate cart totals

#### 6. Remove Item from Cart
- **Method**: `DELETE /api/carts/{cartId}/items/{itemId}`
- **Authentication**: Optional
- **Response**: Updated cart object
- **Business Logic**:
  - Remove item from cart
  - Recalculate cart totals

#### 7. Clear Cart
- **Method**: `DELETE /api/carts/{cartId}`
- **Authentication**: Optional
- **Response**: Success message
- **Business Logic**:
  - Remove all items from cart
  - Reset cart totals

#### 8. Merge Anonymous Cart with User Cart
- **Method**: `POST /api/carts/merge`
- **Authentication**: Required
- **Request Body**:
  ```json
  {
    "anonymousCartId": "uuid",
    "siteId": "uuid"
  }
  ```
- **Response**: Merged cart object
- **Business Logic**:
  - Called when user logs in
  - Merge anonymous cart items into user's cart
  - Handle quantity conflicts (add quantities)
  - Delete anonymous cart after merge

## Business Rules

### Cart Lifecycle
1. **Anonymous Carts**:
   - Created with 7-day expiry
   - Identified by sessionId
   - Automatically cleaned up after expiry

2. **User Carts**:
   - Persist indefinitely until converted to order
   - One active cart per user per site
   - Can be abandoned (status = 'abandoned')

3. **Cart Conversion**:
   - When order is created, cart status becomes 'converted'
   - Cart is preserved for order history

### Inventory Management
- Check inventory before adding items
- Reserve inventory when items added (optional)
- Release inventory when items removed
- Prevent overselling

### Pricing
- Store unit price at time of addition
- Recalculate totals on quantity changes
- Handle price changes gracefully (show original vs current price)

### Security
- Users can only access their own carts
- Anonymous users can only access carts with matching sessionId
- All operations respect tenant isolation
- Validate product/variant ownership within tenant

## Data Models

### Cart Object
```typescript
interface Cart {
  id: string;
  tenantId: string;
  siteId: string;
  userId?: string;
  sessionId?: string;
  status: 'active' | 'abandoned' | 'converted';
  currencyCode: string;
  totalAmountCents: number;
  itemCount: number;
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
  convertedAt?: number;
  items: CartItem[];
}
```

### Cart Item Object
```typescript
interface CartItem {
  id: string;
  cartId: string;
  productId: string;
  variantId: string;
  quantity: number;
  unitPriceCents: number;
  totalPriceCents: number;
  createdAt: number;
  updatedAt: number;
  // Populated fields
  product?: Product;
  variant?: ProductVariant;
}
```

## Cleanup Strategy

### Anonymous Cart Cleanup
- **Cron Job**: Run daily to clean expired carts
- **Query**: `DELETE FROM carts WHERE expires_at < unixepoch() AND user_id IS NULL`
- **Logging**: Track cleanup statistics

### Abandoned Cart Recovery
- **Status Tracking**: Mark carts as 'abandoned' after 24 hours of inactivity
- **Recovery**: Send email reminders (future feature)
- **Analytics**: Track abandonment rates

## Implementation Plan

### Phase 1: Core Cart System
1. Database schema migration
2. Basic CRUD operations
3. Anonymous cart support
4. Authentication integration

### Phase 2: Advanced Features
1. Cart merging on login
2. Inventory integration
3. Price validation
4. Cleanup automation

### Phase 3: Analytics & Recovery
1. Abandoned cart tracking
2. Recovery email system
3. Cart analytics dashboard

## API Examples

### Create Anonymous Cart
```bash
POST /api/carts
{
  "siteId": "site-123",
  "sessionId": "sess_abc123"
}
```

### Add Item to Cart
```bash
POST /api/carts/cart-456/items
{
  "productId": "prod-789",
  "variantId": "var-101", 
  "quantity": 2
}
```

### Get Active Cart
```bash
GET /api/carts/active?siteId=site-123
Authorization: Bearer <token>
```

### Merge Anonymous Cart
```bash
POST /api/carts/merge
{
  "anonymousCartId": "cart-456",
  "siteId": "site-123"
}
Authorization: Bearer <token>
```

## Error Handling

### Common Error Scenarios
1. **Product not found**: Return 404 with clear message
2. **Insufficient inventory**: Return 400 with available quantity
3. **Invalid cart access**: Return 403 for unauthorized access
4. **Expired anonymous cart**: Return 410 with suggestion to create new cart
5. **Cart not found**: Return 404 with helpful message

### Error Response Format
```json
{
  "error": "string",
  "code": "string",
  "details": "object"
}
```

## Testing Strategy

### Unit Tests
- Cart creation logic
- Item addition/removal
- Price calculations
- Cart merging logic

### Integration Tests
- API endpoint testing
- Authentication flows
- Database operations
- Cleanup processes

### End-to-End Tests
- Complete user journey
- Anonymous to authenticated flow
- Cart persistence across sessions
- Cleanup automation

## Performance Considerations

### Database Optimization
- Proper indexing on frequently queried fields
- Efficient cleanup queries
- Connection pooling

### Caching Strategy
- Cache active cart data
- Invalidate on updates
- Session-based caching for anonymous users

### Scalability
- Horizontal scaling considerations
- Database partitioning by tenant
- CDN for static cart data

## Security Considerations

### Data Protection
- Encrypt sensitive cart data
- Secure session management
- Input validation and sanitization

### Access Control
- Tenant isolation enforcement
- User authorization checks
- Anonymous user restrictions

### Rate Limiting
- Prevent cart spam
- Limit API calls per user
- Protect against abuse

---

This specification provides a comprehensive foundation for implementing a robust, scalable cart system that handles both authenticated and anonymous users while maintaining security and performance standards.
