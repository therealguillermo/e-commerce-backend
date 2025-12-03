# Shop Edge API Documentation

## Base URL
- **Development**: `http://localhost:8787`
- **Production**: (Your deployed Cloudflare Workers URL)

## Authentication
The API uses JWT-based authentication with Bearer tokens. Most endpoints require authentication except for health checks, registration, and login.

### Authentication Flow
1. **Register**: Create a new tenant and owner user
2. **Login**: Get access and refresh tokens
3. **Use Access Token**: Include `Authorization: Bearer <token>` header
4. **Refresh Token**: Get new access token when expired

### Token Requirements
- **Access Token**: Short-lived (15 minutes), required for most operations
- **Refresh Token**: Long-lived (7 days), used to get new access tokens
- **Format**: `Authorization: Bearer <jwt_token>`

### Rate Limiting
- Authentication endpoints have rate limiting (15 minutes cooldown after 5 failed attempts)
- Rate limiting is based on email address

---

## API Endpoints

### Health Check Endpoints

#### 1. Root Health Check
```http
GET /
```

**Authentication**: None required

**Response:**
```json
{
  "message": "Shop Edge API is running!",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

#### 2. API Health Check
```http
GET /api/health
```

**Authentication**: None required

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

---

### Authentication Endpoints

#### 1. Register New Tenant
```http
POST /api/tenants/register
Content-Type: application/json
```

**Authentication**: None required

**Note**: This endpoint is part of the tenants module, not the auth module.

**Request Body:**
```json
{
  "tenantName": "My Company",
  "email": "owner@company.com",
  "password": "SecurePass123!"
}
```

**Password Requirements:**
- Minimum 8 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number
- At least one special character (@$!%*?&)

**Response (201):**
```json
{
  "accessToken": "jwt_access_token",
  "refreshToken": "jwt_refresh_token",
  "user": {
    "id": "user-uuid",
    "tenantId": "tenant-uuid",
    "email": "owner@company.com",
    "role": "owner",
    "createdAt": 1705312200
  },
  "tenant": {
    "id": "tenant-uuid",
    "name": "My Company",
    "createdAt": 1705312200
  }
}
```

**Error Responses:**
- `409`: Email already registered
- `429`: Too many registration attempts

#### 2. User Login
```http
POST /api/auth/login
Content-Type: application/json
```

**Authentication**: None required

**Request Body:**
```json
{
  "email": "user@company.com",
  "password": "SecurePass123!"
}
```

**Response (200):**
```json
{
  "accessToken": "jwt_access_token",
  "refreshToken": "jwt_refresh_token",
  "user": {
    "id": "user-uuid",
    "tenantId": "tenant-uuid",
    "email": "user@company.com",
    "role": "owner",
    "createdAt": 1705312200
  },
  "tenant": {
    "id": "tenant-uuid",
    "name": "My Company",
    "createdAt": 1705312200
  }
}
```

**Error Responses:**
- `401`: Invalid credentials
- `429`: Too many login attempts

#### 3. Refresh Access Token
```http
POST /api/auth/refresh
Content-Type: application/json
```

**Authentication**: None required

**Request Body:**
```json
{
  "refreshToken": "jwt_refresh_token"
}
```

**Response (200):**
```json
{
  "accessToken": "new_jwt_access_token",
  "refreshToken": "new_jwt_refresh_token",
  "user": {
    "id": "user-uuid",
    "tenantId": "tenant-uuid",
    "email": "user@company.com",
    "role": "owner",
    "createdAt": 1705312200
  },
  "tenant": {
    "id": "tenant-uuid",
    "name": "My Company",
    "createdAt": 1705312200
  }
}
```

#### 4. Logout
```http
POST /api/auth/logout
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Response (200):**
```json
{
  "message": "Logged out successfully"
}
```

#### 5. Get Current User Profile
```http
GET /api/auth/me
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Response (200):**
```json
{
  "user": {
    "id": "user-uuid",
    "tenantId": "tenant-uuid",
    "email": "user@company.com",
    "role": "owner",
    "createdAt": 1705312200
  },
  "tenant": {
    "id": "tenant-uuid",
    "name": "My Company",
    "createdAt": 1705312200
  }
}
```

#### 6. Change Password
```http
POST /api/auth/change-password
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "currentPassword": "OldPass123!",
  "newPassword": "NewPass123!"
}
```

**Password Requirements:**
- Minimum 8 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number
- At least one special character (@$!%*?&)

**Response (200):**
```json
{
  "message": "Password changed successfully"
}
```

**Error Responses:**
- `401`: Current password is incorrect
- `400`: New password doesn't meet requirements

---

### Tenant Management Endpoints

#### 1. Get Tenant Information
```http
GET /api/tenants/{tenantId}
Authorization: Bearer <access_token>
```

**Authentication**: Required
**Authorization**: User must belong to the requested tenant

**Parameters:**
- `tenantId` (path): Tenant UUID

**Response (200):**
```json
{
  "tenant": {
    "id": "tenant-uuid",
    "name": "My Company",
    "createdAt": 1705312200
  }
}
```

#### 2. Update Tenant Information
```http
PUT /api/tenants/{tenantId}
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required
**Authorization**: Owner role required

**Request Body:**
```json
{
  "name": "Updated Company Name"
}
```

**Response (200):**
```json
{
  "tenant": {
    "id": "tenant-uuid",
    "name": "Updated Company Name",
    "createdAt": 1705312200
  }
}
```

#### 3. Get Tenant Users
```http
GET /api/tenants/{tenantId}/users
Authorization: Bearer <access_token>
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Response (200):**
```json
{
  "users": [
    {
      "id": "user-uuid",
      "email": "user@company.com",
      "role": "owner",
      "createdAt": 1705312200
    }
  ]
}
```

#### 4. Create Tenant User
```http
POST /api/tenants/{tenantId}/users
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Request Body:**
```json
{
  "email": "newuser@company.com",
  "password": "SecurePass123!",
  "role": "staff"
}
```

**Response (201):**
```json
{
  "user": {
    "id": "user-uuid",
    "tenantId": "tenant-uuid",
    "email": "newuser@company.com",
    "role": "staff",
    "createdAt": 1705312200
  }
}
```

#### 5. Get Tax Settings
```http
GET /api/tenants/{tenantId}/tax-settings
Authorization: Bearer <access_token>
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Response (200):**
```json
{
  "settings": {
    "id": "uuid",
    "tenantId": "uuid",
    "enabledStates": ["CA", "NY", "TX"],
    "taxCalculationMethod": "manual" | "stripe_tax",
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

#### 6. Update Tax Settings
```http
PUT /api/tenants/{tenantId}/tax-settings
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Request Body:**
```json
{
  "enabledStates": ["CA", "NY"],
  "taxCalculationMethod": "manual" | "stripe_tax"
}
```

**Response (200):**
```json
{
  "settings": {
    "id": "uuid",
    "tenantId": "uuid",
    "enabledStates": ["CA", "NY"],
    "taxCalculationMethod": "stripe_tax",
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

#### 7. Get Payment Settings
```http
GET /api/tenants/{tenantId}/payment-settings
Authorization: Bearer <access_token>
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Response (200):**
```json
{
  "settings": {
    "id": "uuid",
    "tenantId": "uuid",
    "stripeFeeHandling": "tenant_absorbs" | "customer_pays",
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

#### 8. Update Payment Settings
```http
PUT /api/tenants/{tenantId}/payment-settings
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Request Body:**
```json
{
  "stripeFeeHandling": "tenant_absorbs" | "customer_pays"
}
```

**Response (200):**
```json
{
  "settings": {
    "id": "uuid",
    "tenantId": "uuid",
    "stripeFeeHandling": "customer_pays",
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

---

### Products Endpoints

#### 1. Get All Products
```http
GET /api/products?tenantId={tenantId}&limit={limit}&offset={offset}
```

**Authentication**: Not required (Public endpoint)

**Parameters:**
- `tenantId` (query, required): Tenant UUID
- `limit` (query, optional): Number of products to return (default: 50, max: 100)
- `offset` (query, optional): Number of products to skip (default: 0)

**Response (200):**
```json
{
  "products": [
    {
      "id": "product-uuid",
      "tenantId": "tenant-uuid",
      "siteId": "site-uuid",
      "categoryId": "category-uuid",
      "slug": "product-slug",
      "title": "Product Name",
      "description": "Product description",
      "status": "active",
      "priceAmountCents": 2999,
      "currencyCode": "USD",
      "sku": "PROD-001",
      "createdAt": 1705312200,
      "updatedAt": 1705312200
    }
  ]
}
```

**Note**: All products include a `categoryId` field. Each product must have exactly one category. Products have prices stored directly (no variants).

#### 2. Get Single Product
```http
GET /api/products/{id}
```

**Authentication**: Not required (Public endpoint)

**Parameters:**
- `id` (path): Product UUID

**Response (200):**
```json
{
  "product": {
    "id": "product-uuid",
    "tenantId": "tenant-uuid",
    "siteId": "site-uuid",
    "categoryId": "category-uuid",
    "slug": "product-slug",
    "title": "Product Name",
    "description": "Product description",
    "status": "active",
    "priceAmountCents": 2999,
    "currencyCode": "USD",
    "sku": "PROD-001",
    "createdAt": 1705312200,
    "updatedAt": 1705312200
  }
}
```

**Note**: Every product includes a `categoryId` field indicating its category. Prices are stored directly on products.

#### 3. Create Product
```http
POST /api/products
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "siteId": "site-uuid",
  "slug": "product-slug",
  "title": "Product Name",
  "description": "Product description",
  "status": "draft",
  "categoryId": "category-uuid",
  "priceAmountCents": 2999,
  "currencyCode": "USD",
  "sku": "PROD-001",
  "initialQuantity": 100
}
```

**Field Descriptions:**
- `siteId` (required): Site UUID where the product belongs
- `slug` (required): Unique product slug within the site
- `title` (required): Product title
- `description` (optional): Product description
- `status` (optional): Product status - `draft`, `active`, or `archived` (defaults to `draft`)
- `categoryId` (optional): Category UUID. If not provided, product will be assigned to the "Main" category (auto-created if it doesn't exist)
- `priceAmountCents` (required): Product price in cents (e.g., 2999 = $29.99)
- `currencyCode` (required): ISO 4217 currency code (e.g., "USD")
- `sku` (required): Stock Keeping Unit identifier
- `initialQuantity` (optional): Initial inventory quantity (defaults to 0)

**Important**: Every product must have exactly one category. If `categoryId` is omitted, the product will automatically be assigned to the site's "Main" category. Prices are stored directly on products (no variants).

**Response (201):**
```json
{
  "product": {
    "id": "generated-uuid",
    "tenantId": "tenant-uuid",
    "siteId": "site-uuid",
    "categoryId": "category-uuid",
    "slug": "product-slug",
    "title": "Product Name",
    "description": "Product description",
    "status": "draft",
    "createdAt": 1705312200,
    "updatedAt": 1705312200
  }
}
```

#### 4. Update Product
```http
PUT /api/products/{id}
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "categoryId": "new-category-uuid",
  "slug": "updated-slug",
  "title": "Updated Product Name",
  "description": "Updated description",
  "status": "active",
  "priceAmountCents": 3999,
  "currencyCode": "USD",
  "sku": "PROD-001-UPDATED"
}
```

**Field Descriptions:**
- `categoryId` (optional): Category UUID. If provided, the product's category will be changed to this category. The category must belong to the same tenant and site.
- `slug` (optional): Updated product slug
- `title` (optional): Updated product title
- `description` (optional): Updated product description
- `status` (optional): Updated product status
- `priceAmountCents` (optional): Updated product price in cents
- `currencyCode` (optional): Updated currency code
- `sku` (optional): Updated SKU identifier

**Response (200):**
```json
{
  "product": {
    "id": "product-uuid",
    "tenantId": "tenant-uuid",
    "siteId": "site-uuid",
    "categoryId": "new-category-uuid",
    "slug": "updated-slug",
    "title": "Updated Product Name",
    "description": "Updated description",
    "status": "active",
    "createdAt": 1705312200,
    "updatedAt": 1705312200
  }
}
```

#### 5. Delete Product
```http
DELETE /api/products/{id}
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Response (200):**
```json
{
  "message": "Product deleted successfully"
}
```

---

### Sites Endpoints

#### 1. Create Site
```http
POST /api/sites
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "slug": "my-store",
  "title": "My Store",
  "url": "https://mystore.com"
}
```

**Field Descriptions:**
- `slug` (required): Unique site slug within the tenant
- `title` (optional): Site title
- `url` (optional): Site URL

**Important**: When a site is created, a default "Main" category is automatically created for that site. This ensures all products have a category to be assigned to.

**Response (201):**
```json
{
  "site": {
    "id": "site-uuid",
    "tenantId": "tenant-uuid",
    "slug": "my-store",
    "title": "My Store",
    "url": "https://mystore.com",
    "createdAt": 1705312200
  }
}
```

#### 2. List Sites
```http
GET /api/sites
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Response (200):**
```json
{
  "sites": [
    {
      "id": "site-uuid",
      "tenantId": "tenant-uuid",
      "slug": "my-store",
      "title": "My Store",
      "url": "https://mystore.com",
      "createdAt": 1705312200
    }
  ]
}
```

#### 3. Get Single Site
```http
GET /api/sites/{id}
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Response (200):**
```json
{
  "site": {
    "id": "site-uuid",
    "tenantId": "tenant-uuid",
    "slug": "my-store",
    "title": "My Store",
    "url": "https://mystore.com",
    "createdAt": 1705312200
  }
}
```

#### 4. Update Site
```http
PUT /api/sites/{id}
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required (Owner role only)

**Request Body:**
```json
{
  "slug": "updated-slug",
  "title": "Updated Store Title",
  "url": "https://newurl.com"
}
```

**Response (200):**
```json
{
  "site": {
    "id": "site-uuid",
    "tenantId": "tenant-uuid",
    "slug": "updated-slug",
    "title": "Updated Store Title",
    "url": "https://newurl.com",
    "createdAt": 1705312200
  }
}
```

#### 5. Delete Site
```http
DELETE /api/sites/{id}
Authorization: Bearer <access_token>
```

**Authentication**: Required (Owner role only)

**Response (200):**
```json
{
  "message": "Site deleted successfully"
}
```

---

### Categories Endpoints

#### 1. Get All Categories
```http
GET /api/categories?siteId={siteId}&limit={limit}&offset={offset}
```

**Authentication**: Not required (Public endpoint)

**Parameters:**
- `siteId` (query, required): Site UUID
- `limit` (query, optional): Number of categories to return (default: 50, max: 100)
- `offset` (query, optional): Number of categories to skip (default: 0)

**Response (200):**
```json
{
  "categories": [
    {
      "id": "category-uuid",
      "tenantId": "tenant-uuid",
      "siteId": "site-uuid",
      "slug": "category-slug",
      "name": "Category Name",
      "parentId": "parent-category-uuid"
    }
  ]
}
```

#### 2. Get Single Category
```http
GET /api/categories/{id}
```

**Authentication**: Not required (Public endpoint)

**Response (200):**
```json
{
  "category": {
    "id": "category-uuid",
    "tenantId": "tenant-uuid",
    "siteId": "site-uuid",
    "slug": "category-slug",
    "name": "Category Name",
    "parentId": "parent-category-uuid"
  }
}
```

#### 3. Create Category
```http
POST /api/categories
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "siteId": "site-uuid",
  "slug": "category-slug",
  "name": "Category Name",
  "parentId": "parent-category-uuid"
}
```

**Response (201):**
```json
{
  "category": {
    "id": "generated-uuid",
    "tenantId": "tenant-uuid",
    "siteId": "site-uuid",
    "slug": "category-slug",
    "name": "Category Name",
    "parentId": "parent-category-uuid"
  }
}
```

#### 4. Update Category
```http
PUT /api/categories/{id}
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "slug": "updated-slug",
  "name": "Updated Category Name",
  "parentId": "new-parent-uuid"
}
```

**Response (200):**
```json
{
  "category": {
    "id": "category-uuid",
    "tenantId": "tenant-uuid",
    "siteId": "site-uuid",
    "slug": "updated-slug",
    "name": "Updated Category Name",
    "parentId": "new-parent-uuid"
  }
}
```

#### 5. Delete Category
```http
DELETE /api/categories/{id}
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Response (200):**
```json
{
  "message": "Category deleted successfully"
}
```

#### 6. Get Category Hierarchy
```http
GET /api/categories/hierarchy/{siteId}
```

**Authentication**: Not required (Public endpoint)

**Path Parameters:**
- `siteId` (path, UUID): Site ID

**Response (200):**
```json
{
  "categories": [
    {
      "id": "category-uuid",
      "tenantId": "tenant-uuid",
      "siteId": "site-uuid",
      "slug": "parent-category",
      "name": "Parent Category",
      "parentId": null,
      "children": [
        {
          "id": "child-category-uuid",
          "tenantId": "tenant-uuid",
          "siteId": "site-uuid",
          "slug": "child-category",
          "name": "Child Category",
          "parentId": "category-uuid",
          "children": []
        }
      ]
    }
  ]
}
```

**Note**: Returns only root categories (categories without parents) at the top level, with nested children arrays.

---

### Images Endpoints

#### 1. Upload Image
```http
POST /api/images?tenantId={tenantId}&siteId={siteId}&name={name}
Authorization: Bearer <access_token>
Content-Type: multipart/form-data
```

**Authentication**: Required

**Parameters:**
- `tenantId` (query, required): Tenant UUID
- `siteId` (query, required): Site UUID
- `name` (query, optional): Custom name for the image

**Request Body:**
- `file` (form-data): Image file

**Response (201):**
```json
{
  "image": {
    "id": "image-uuid",
    "tenantId": "tenant-uuid",
    "siteId": "site-uuid",
    "r2Key": "tenant-uuid/site-uuid/image-uuid/filename.jpg",
    "name": "filename.jpg",
    "contentType": "image/jpeg",
    "sizeBytes": 1024000,
    "createdAt": 1705312200
  }
}
```

#### 2. List Images
```http
GET /api/images?tenantId={tenantId}&siteId={siteId}&limit={limit}&offset={offset}
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Parameters:**
- `tenantId` (query, required): Tenant UUID
- `siteId` (query, optional): Site UUID to filter by
- `limit` (query, optional): Number of images to return (default: 50)
- `offset` (query, optional): Number of images to skip (default: 0)

**Response (200):**
```json
{
  "images": [
    {
      "id": "image-uuid",
      "tenantId": "tenant-uuid",
      "siteId": "site-uuid",
      "r2Key": "tenant-uuid/site-uuid/image-uuid/filename.jpg",
      "name": "filename.jpg",
      "contentType": "image/jpeg",
      "sizeBytes": 1024000,
      "createdAt": 1705312200
    }
  ]
}
```

#### 3. Get Raw Image (Public)
```http
GET /api/images/raw/{id}
```

**Authentication**: Not required (Public endpoint)

**Path Parameters:**
- `id` (path, UUID): Image ID

**Response (200):**
- Content-Type: `image/jpeg` (or appropriate image type)
- Body: Raw image bytes
- Headers: Cache-Control, CORS headers included

**Error Responses:**
- `404`: Image not found

#### 4. Delete Image
```http
DELETE /api/images/{id}
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Path Parameters:**
- `id` (path, UUID): Image ID

**Response (200):**
```json
{
  "message": "Image deleted successfully",
  "deleted": true
}
```

**Error Responses:**
- `400`: Image is still in use (referenced by product or site)
- `404`: Image not found

**Note**: Image deletion is prevented if the image is referenced by products or site settings.

---

### Orders Endpoints

#### 1. Create Order
```http
POST /api/orders
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "siteId": "site-uuid",
  "customerEmail": "customer@example.com",
  "customerName": "John Doe",
  "shippingAddress": {
    "street": "123 Main St",
    "city": "New York",
    "state": "NY",
    "zip": "10001",
    "country": "US"
  },
  "billingAddress": {
    "street": "123 Main St",
    "city": "New York",
    "state": "NY",
    "zip": "10001",
    "country": "US"
  },
  "items": [
    {
      "productId": "product-uuid",
      "quantity": 2
    }
  ],
  "taxCents": 980,
  "shippingCents": 500,
  "discountCents": 0,
  "currencyCode": "USD",
  "notes": "Optional order notes"
}
```

**Important Security Notes:**
- **NO PRICES IN REQUEST**: Frontend must NOT send `unitPriceCents`, `subtotalCents`, `totalCents`, etc.
- **Server-Side Calculation**: All prices are fetched from the database and calculated server-side
- **Price Locking**: Prices are locked at order creation time in the `order_items` table

**Field Descriptions:**
- `siteId` (required): Site UUID
- `customerEmail` (required): Customer email address
- `customerName` (required): Customer full name
- `shippingAddress` (required): Shipping address object
- `billingAddress` (required): Billing address object
- `items` (required): Array of order items (only `productId` and `quantity`)
- `taxCents` (optional): Tax amount in cents (defaults to 0)
- `shippingCents` (optional): Shipping cost in cents (defaults to 0)
- `discountCents` (optional): Discount amount in cents (defaults to 0)
- `currencyCode` (optional): Currency code (defaults to "USD")
- `notes` (optional): Optional order notes

**Response (201):**
```json
{
  "order": {
    "id": "order-uuid",
    "tenantId": "tenant-uuid",
    "siteId": "site-uuid",
    "userId": "user-uuid",
    "orderNumber": "ORD-2025-0001",
    "status": "pending",
    "paymentStatus": "pending",
    "currencyCode": "USD",
    "subtotalCents": 5998,
    "taxCents": 980,
    "shippingCents": 500,
    "discountCents": 0,
    "totalCents": 7478,
    "customerEmail": "customer@example.com",
    "customerName": "John Doe",
    "stripePaymentIntentId": "pi_...",
    "createdAt": 1705312200
  },
  "paymentIntent": {
    "id": "pi_...",
    "clientSecret": "pi_..._secret_..."
  }
}
```

**Note**: 
- If Stripe is not configured, `paymentIntent` will be `null` and `paymentStatus` will be `"unpaid"`.
- All prices are calculated server-side from database. Frontend must NOT send prices in the request.
- Inventory is automatically deducted when order is created (if inventory tracking is enabled).

#### 2. Get Single Order
```http
GET /api/orders/{id}
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Response (200):**
```json
{
  "order": {
    "id": "order-uuid",
    "orderNumber": "ORD-2025-0001",
    "status": "pending",
    "paymentStatus": "pending",
    "totalCents": 7478,
    "customerEmail": "customer@example.com",
    "stripePaymentIntentId": "pi_...",
    "createdAt": 1705312200
  },
  "items": [
    {
      "id": "item-uuid",
      "productId": "product-uuid",
      "productTitle": "Product Name",
      "quantity": 2,
      "unitPriceCents": 2999,
      "totalPriceCents": 5998
    }
  ]
}
```

#### 3. List Orders
```http
GET /api/orders?siteId={siteId}&status={status}&limit={limit}&offset={offset}
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Query Parameters:**
- `siteId` (optional): Filter by site UUID
- `status` (optional): Filter by order status
- `limit` (optional): Number of orders to return (default: 50, max: 100)
- `offset` (optional): Number of orders to skip (default: 0)

**Response (200):**
```json
{
  "orders": [
    {
      "id": "order-uuid",
      "orderNumber": "ORD-2025-0001",
      "status": "pending",
      "paymentStatus": "pending",
      "totalCents": 7478,
      "customerEmail": "customer@example.com",
      "createdAt": 1705312200
    }
  ],
  "total": 1
}
```

#### 4. Update Order Status
```http
PUT /api/orders/{id}/status
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Request Body:**
```json
{
  "status": "processing"
}
```

**Valid Status Values:**
- `pending` - Order created, awaiting processing
- `processing` - Order being prepared
- `shipped` - Order has been shipped
- `delivered` - Order delivered to customer
- `cancelled` - Order cancelled
- `refunded` - Order refunded

**Response (200):**
```json
{
  "order": {
    "id": "order-uuid",
    "status": "processing",
    "updatedAt": 1705312300
  }
}
```

#### 5. Cancel Order
```http
POST /api/orders/{id}/cancel
Authorization: Bearer <access_token>
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Response (200):**
```json
{
  "order": {
    "id": "order-uuid",
    "status": "cancelled",
    "cancelledAt": 1705312400
  },
  "message": "Order cancelled successfully"
}
```

**Note**: Cancelling an order will:
- Restore inventory for all items
- If payment was successful, initiate a Stripe refund
- Set `cancelledAt` timestamp

---

### Payments Endpoints

#### 1. Confirm Payment
```http
POST /api/orders/{id}/payments/confirm
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "paymentIntentId": "pi_..."
}
```

**Response (200):**
```json
{
  "order": {
    "id": "order-uuid",
    "paymentStatus": "succeeded",
    "stripePaymentIntentId": "pi_..."
  },
  "message": "Payment confirmed successfully"
}
```

---

### Webhooks

#### 1. Stripe Webhook Handler
```http
POST /api/webhooks/stripe
Stripe-Signature: <signature>
```

**Authentication**: None (verified via Stripe signature)

**Handled Events:**
- `payment_intent.succeeded` - Updates order payment status and decreases inventory
- `payment_intent.payment_failed` - Updates order payment status
- `payment_intent.canceled` - Updates order payment status
- `charge.refunded` - Updates order payment status and restores inventory

**Response (200):**
```json
{
  "received": true
}
```

**Note**: This endpoint verifies the Stripe webhook signature before processing events.

---

### Inventory Endpoints

#### 1. List Inventory Records
```http
GET /api/inventory?siteId={siteId}&productId={productId}&limit={limit}&offset={offset}
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Query Parameters:**
- `siteId` (optional, UUID): Filter by site ID
- `productId` (optional, UUID): Filter by product ID
- `limit` (optional, number): Maximum number of records (default: 50)
- `offset` (optional, number): Number of records to skip (default: 0)

**Response (200):**
```json
{
  "inventories": [
    {
      "id": "uuid",
      "tenantId": "uuid",
      "siteId": "uuid",
      "productId": "uuid",
      "quantity": 100,
      "safetyStock": 10
    }
  ],
  "total": 1
}
```

#### 2. Get Inventory for Product
```http
GET /api/inventory/{productId}
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Path Parameters:**
- `productId` (path, UUID): Product ID

**Response (200):**
```json
{
  "inventory": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "productId": "uuid",
    "quantity": 100,
    "safetyStock": 10
  }
}
```

**Note**: `quantity = -1` means unlimited inventory. If no inventory record exists, product is treated as unlimited.

#### 3. Create Inventory Record
```http
POST /api/inventory
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "siteId": "uuid",
  "productId": "uuid",
  "quantity": 100,
  "safetyStock": 0
}
```

**Response (201):**
```json
{
  "inventory": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "productId": "uuid",
    "quantity": 100,
    "safetyStock": 0
  }
}
```

#### 4. Update Inventory Record
```http
PUT /api/inventory/{productId}
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "quantity": 150,
  "safetyStock": 15
}
```

**Response (200):**
```json
{
  "inventory": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "productId": "uuid",
    "quantity": 150,
    "safetyStock": 15
  }
}
```

---

### Showcases Endpoints

#### 1. Get Showcase by Site ID
```http
GET /api/showcases?siteId={siteId}
```

**Authentication**: Not required (Public endpoint)

**Query Parameters:**
- `siteId` (required, UUID): Site ID

**Response (200):**
```json
{
  "showcase": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "imageIds": ["uuid1", "uuid2"],
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

#### 2. Get Showcase by ID
```http
GET /api/showcases/{id}
```

**Authentication**: Not required (Public endpoint)

**Response (200):**
```json
{
  "showcase": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "imageIds": ["uuid1", "uuid2"],
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

#### 3. Create Showcase
```http
POST /api/showcases
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "siteId": "uuid",
  "imageIds": ["uuid1", "uuid2"]
}
```

**Response (201):**
```json
{
  "showcase": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "imageIds": ["uuid1", "uuid2"],
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

**Note**: Each site can only have one showcase. Returns 409 if showcase already exists.

#### 4. Update Showcase
```http
PUT /api/showcases/{id}
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:**
```json
{
  "imageIds": ["uuid1", "uuid2", "uuid3"]
}
```

**Response (200):**
```json
{
  "showcase": {
    "id": "uuid",
    "tenantId": "uuid",
    "siteId": "uuid",
    "imageIds": ["uuid1", "uuid2", "uuid3"],
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

#### 5. Delete Showcase
```http
DELETE /api/showcases/{id}
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Response (200):**
```json
{
  "message": "Showcase deleted successfully"
}
```

---

### Site Builder Endpoints

#### 1. Get Site Configuration
```http
GET /api/sites/{siteId}/config
Authorization: Bearer <access_token>
```

**Authentication**: Required

**Path Parameters:**
- `siteId` (path, UUID): Site ID

**Response (200):**
```json
{
  "config": {
    "version": 1,
    "theme": "light",
    "header": { ... },
    "footer": { ... },
    "pages": [ ... ]
  }
}
```

**Note**: Returns default template if no configuration exists.

#### 2. Update Site Configuration
```http
PUT /api/sites/{siteId}/config
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Request Body:** Complete `SiteConfig` object (validated with Zod schema)

**Response (200):**
```json
{
  "config": { ... }
}
```

#### 3. AI Chat for Site Builder
```http
POST /api/sites/{siteId}/builder/chat
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required

**Rate Limiting**: 10 requests per minute

**Request Body:**
```json
{
  "prompt": "Add a testimonials section after the hero",
  "conversationHistory": [
    {
      "role": "user",
      "content": "Create a homepage with hero section"
    },
    {
      "role": "assistant",
      "content": "Created homepage with hero section"
    }
  ]
}
```

**Response (200):**
```json
{
  "config": { ... },
  "message": "Added testimonials section after hero section",
  "reasoning": "Created new testimonials section while preserving all existing sections"
}
```

**Note**: Requires `OPENAI_API_KEY` environment variable. Uses GPT-4o model.

#### 4. Live Preview (SSE)
```http
GET /api/sites/{siteId}/builder/preview?token={access_token}
```

**Authentication**: Required (supports token query parameter for EventSource)

**Response**: `text/event-stream`

**Event Types:**
- `initial`: Initial configuration sent on connection
- `config-updated`: Broadcast when configuration changes
- `ping`: Keep-alive ping every 30 seconds

#### 5. Public Storefront
```http
GET /sites/{siteId}/*
```

**Authentication**: Not required (Public endpoint)

**Path Parameters:**
- `siteId` (path, UUID): Site ID
- `*` (path): Page path (e.g., `/`, `/shop`, `/about`)

**Response**: `text/html` - Fully rendered HTML page

**Note**: Renders complete storefront from SiteConfig with header, sections, footer, and inline styles.

---

### Tenant Finance Endpoints

#### 1. Create/Get Stripe Connected Account
```http
POST /api/finance/tenants/{tenantId}/account
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Request Body (optional):**
```json
{
  "email": "tenant@example.com",
  "country": "US",
  "businessType": "company",
  "defaultCurrency": "USD"
}
```

**Response (200/201):**
```json
{
  "account": {
    "id": "uuid",
    "tenantId": "uuid",
    "stripeAccountId": "acct_1234567890",
    "status": "pending" | "active" | "limited" | "restricted" | "review",
    "chargesEnabled": false,
    "payoutsEnabled": false,
    "detailsSubmitted": false,
    "capabilities": {},
    "requirements": {
      "currentlyDue": [],
      "disabledReason": null,
      "dueBy": null
    },
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

#### 2. Get Stripe Account Info
```http
GET /api/finance/tenants/{tenantId}/account?refresh={true|false}
Authorization: Bearer <access_token>
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Query Parameters:**
- `refresh` (optional, boolean): Force refresh from Stripe API

**Response (200):**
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
    "requirements": { ... },
    "lastOnboarding": {
      "url": "https://connect.stripe.com/...",
      "createdAt": 1234567890
    },
    "financeSnapshot": { ... },
    "snapshotUpdatedAt": 1234567890,
    "createdAt": 1234567890,
    "updatedAt": 1234567890
  }
}
```

#### 3. Generate Onboarding Link
```http
POST /api/finance/tenants/{tenantId}/account/onboarding-link
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Request Body (optional):**
```json
{
  "returnUrl": "https://example.com/return",
  "refreshUrl": "https://example.com/refresh",
  "collect": "currently_due"
}
```

**Response (200):**
```json
{
  "url": "https://connect.stripe.com/setup/...",
  "expiresAt": 1234567890,
  "state": "uuid",
  "returnUrl": "https://example.com/return?stripe_onboarding_state=uuid&stripe_onboarding_phase=return",
  "refreshUrl": "https://example.com/refresh?stripe_onboarding_state=uuid&stripe_onboarding_phase=refresh"
}
```

#### 4. Get Financial Snapshot
```http
GET /api/finance/tenants/{tenantId}/financials?forceRefresh={true|false}
Authorization: Bearer <access_token>
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Response (200):**
```json
{
  "snapshot": {
    "fetchedAt": 1234567890,
    "balances": {
      "pending": [{"amount": 10000, "currency": "USD"}],
      "available": [{"amount": 50000, "currency": "USD"}],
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
        "method": "standard"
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

**Note**: Snapshot is cached for 5 minutes. Set `forceRefresh=true` to bypass cache.

#### 5. Create Payout
```http
POST /api/finance/tenants/{tenantId}/payouts
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Authentication**: Required
**Authorization**: Admin or Owner role required

**Request Body:**
```json
{
  "amount": 10000,
  "currency": "USD",
  "method": "standard" | "instant",
  "statementDescriptor": "Payout",
  "description": "Monthly payout"
}
```

**Response (200):**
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
    "description": "Monthly payout"
  },
  "snapshot": { ... }
}
```

---

### Payments Endpoints

**Note**: Payment confirmation endpoints are public (no authentication required) to allow frontend Stripe.js integration.

#### 1. Confirm Payment
```http
POST /api/orders/{id}/payments/confirm
Content-Type: application/json
```

**Authentication**: Not required (public endpoint)

**Request Body:**
```json
{
  "paymentIntentId": "pi_..."
}
```

**Response (200):**
```json
{
  "order": {
    "id": "order-uuid",
    "paymentStatus": "succeeded",
    "stripePaymentIntentId": "pi_..."
  },
  "message": "Payment confirmed successfully"
}
```

#### 2. Mock Payment (Development Only)
```http
POST /api/orders/{id}/payments/mock
Content-Type: application/json
```

**Authentication**: Not required (public endpoint)

**Request Body:**
```json
{
  "success": true
}
```

**Response (200):**
```json
{
  "order": {
    "id": "order-uuid",
    "status": "processing",
    "paymentStatus": "succeeded"
  }
}
```

**Note**: Only available when `ENVIRONMENT === 'development'` or `STRIPE_SECRET_KEY` is not set.

---

## Error Responses

### Common Error Codes

**400 Bad Request:**
```json
{
  "error": "Invalid request data",
  "details": "Specific validation error message"
}
```

**401 Unauthorized:**
```json
{
  "error": "Authorization header missing or invalid"
}
```

**403 Forbidden:**
```json
{
  "error": "Access denied",
  "required": ["owner"],
  "current": "staff"
}
```

**404 Not Found:**
```json
{
  "error": "Resource not found"
}
```

**409 Conflict:**
```json
{
  "error": "Resource already exists"
}
```

**429 Too Many Requests:**
```json
{
  "error": "Too many requests",
  "retryAfter": 900
}
```

**500 Internal Server Error:**
```json
{
  "error": "Internal server error"
}
```

---

## Authentication & Authorization

### User Roles
- **owner**: Full access to tenant and all resources
- **admin**: Access to tenant management and user management
- **staff**: Limited access to tenant resources

### Middleware Limitations
1. **Authentication Middleware**: Validates JWT tokens and extracts user information
2. **Tenant Isolation**: Ensures users can only access their own tenant's data
3. **Role-based Access**: Restricts certain operations to specific roles
4. **Rate Limiting**: Prevents brute force attacks on authentication endpoints

### Security Features
- JWT tokens with expiration
- Password complexity requirements
- Rate limiting on authentication endpoints
- Tenant data isolation
- Role-based access control

---

## Product Categories System

### Category Requirements
- **Every product must have exactly one category** - This is enforced at the database level
- Products cannot exist without a category
- Category assignment is required for proper product organization

### Default Behavior

#### Site Creation
When you create a new site, a default **"Main"** category is automatically created for that site:
- **Slug**: `"main"`
- **Name**: `"Main"`
- This ensures every site has at least one category available for products

#### Product Creation
When creating a product:
- **If `categoryId` is provided**: Product is assigned to the specified category
- **If `categoryId` is omitted**: Product is automatically assigned to the site's "Main" category
- **If "Main" category doesn't exist**: It will be auto-created before assigning the product

#### Category Changes
- Products can be moved between categories using the `PUT /api/products/{id}` endpoint
- Simply provide a new `categoryId` in the update request
- The old category assignment is replaced with the new one

### Example Workflow

```bash
# 1. Create a site (automatically creates "Main" category)
POST /api/sites
→ Site created, "Main" category auto-created

# 2. Create a product without categoryId (assigned to Main)
POST /api/products { "siteId": "...", "slug": "product-1", "title": "Product 1" }
→ Product created with categoryId pointing to "Main" category

# 3. Create another category
POST /api/categories { "siteId": "...", "slug": "electronics", "name": "Electronics" }
→ New category created

# 4. Create product with specific category
POST /api/products { "siteId": "...", "categoryId": "electronics-id", "slug": "product-2", "title": "Product 2" }
→ Product created in "Electronics" category

# 5. Move product to different category
PUT /api/products/{id} { "categoryId": "electronics-id" }
→ Product moved from "Main" to "Electronics"
```

---

## Testing Your API

### Using curl

#### Authentication Flow
```bash
# 1. Register a new tenant
curl -X POST http://localhost:8787/api/tenants/register \
  -H "Content-Type: application/json" \
  -d '{
    "tenantName": "Test Company",
    "email": "test@example.com",
    "password": "TestPass123!"
  }'

# 2. Login (if you already have an account)
curl -X POST http://localhost:8787/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPass123!"
  }'

# 3. Use the access token for authenticated requests
curl -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  http://localhost:8787/api/auth/me
```

#### Test Products
```bash
# Get products (public endpoint - no authentication required)
curl "http://localhost:8787/api/products?tenantId=YOUR_TENANT_ID"

# Create a product
# Note: categoryId is optional - defaults to "Main" category if omitted
curl -X POST http://localhost:8787/api/products \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "siteId": "YOUR_SITE_ID",
    "slug": "test-product",
    "title": "Test Product",
    "description": "A test product",
    "status": "draft",
    "categoryId": "YOUR_CATEGORY_ID"
  }'

# Create a site (automatically creates "Main" category)
curl -X POST http://localhost:8787/api/sites \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "slug": "my-store",
    "title": "My Store"
  }'
```

#### Test Images
```bash
# Upload an image
curl -X POST "http://localhost:8787/api/images?tenantId=YOUR_TENANT_ID&siteId=YOUR_SITE_ID" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -F "file=@/path/to/image.jpg"

# List images
curl -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  "http://localhost:8787/api/images?tenantId=YOUR_TENANT_ID"
```

#### Test Orders
```bash
# Create an order (prices calculated server-side - do NOT send prices)
curl -X POST http://localhost:8787/api/orders \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "siteId": "YOUR_SITE_ID",
    "customerEmail": "customer@example.com",
    "customerName": "John Doe",
    "shippingAddress": {
      "street": "123 Main St",
      "city": "New York",
      "state": "NY",
      "zip": "10001",
      "country": "US"
    },
    "billingAddress": {
      "street": "123 Main St",
      "city": "New York",
      "state": "NY",
      "zip": "10001",
      "country": "US"
    },
    "items": [
      {
        "productId": "PRODUCT_UUID_1",
        "quantity": 2
      },
      {
        "productId": "PRODUCT_UUID_2",
        "quantity": 1
      }
    ],
    "taxCents": 980,
    "shippingCents": 500,
    "discountCents": 0
  }'

# Get order details
curl -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  "http://localhost:8787/api/orders/ORDER_UUID"

# List all orders
curl -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  "http://localhost:8787/api/orders?siteId=YOUR_SITE_ID"

# Update order status (admin/owner only)
curl -X PUT "http://localhost:8787/api/orders/ORDER_UUID/status" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status": "processing"}'

# Cancel order (admin/owner only)
curl -X POST "http://localhost:8787/api/orders/ORDER_UUID/cancel" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Using Browser
Navigate to:
- `http://localhost:8787/` - Root health check
- `http://localhost:8787/api/health` - API health check
- `http://localhost:8787/api/docs` - Interactive API documentation (Swagger UI)

---

## Development Notes

- **Framework**: Hono with OpenAPI integration
- **Database**: Drizzle ORM with Cloudflare D1
- **Storage**: Cloudflare R2 for images
- **Payments**: Stripe PaymentIntents with direct fetch API (Cloudflare Workers compatible)
- **Authentication**: JWT with bcrypt password hashing
- **Validation**: Zod schemas for request/response validation
- **CORS**: Enabled for all origins
- **Logging**: Request/response logging enabled
- **Rate Limiting**: Applied to authentication endpoints
- **Multi-tenancy**: Complete tenant isolation enforced
- **Security**: Server-side price calculation prevents price manipulation
