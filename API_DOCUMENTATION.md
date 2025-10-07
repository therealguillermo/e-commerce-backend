# Shop Edge API Documentation

## Base URL
- **Development**: `http://localhost:8787`
- **Production**: (Your deployed Cloudflare Workers URL)

## Authentication
Currently no authentication is required, but endpoints may require specific parameters.

---

## Endpoints

### Health Check Endpoints

#### 1. Root Health Check
```http
GET /
```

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

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

---

### Products Endpoints

#### 1. Get All Products
```http
GET /api/products?tenantId={tenantId}
```

**Parameters:**
- `tenantId` (required): The tenant ID to filter products

**Response:**
```json
{
  "products": [
    {
      "id": "uuid",
      "tenantId": "tenant-uuid",
      "title": "Product Name",
      "priceCents": 1999,
      "imageKey": "image-key",
      "published": true
    }
  ]
}
```

**Error Response (400):**
```json
{
  "error": "tenantId is required"
}
```

#### 2. Get Single Product
```http
GET /api/products/{id}
```

**Parameters:**
- `id` (path): Product ID

**Response:**
```json
{
  "product": {
    "id": "uuid",
    "tenantId": "tenant-uuid",
    "title": "Product Name",
    "priceCents": 1999,
    "imageKey": "image-key",
    "published": true
  }
}
```

**Error Response (404):**
```json
{
  "error": "Product not found"
}
```

#### 3. Create Product
```http
POST /api/products
Content-Type: application/json
```

**Request Body:**
```json
{
  "tenantId": "tenant-uuid",
  "title": "Product Name",
  "priceCents": 1999,
  "imageKey": "image-key",
  "published": true
}
```

**Response (201):**
```json
{
  "product": {
    "id": "generated-uuid",
    "tenantId": "tenant-uuid",
    "title": "Product Name",
    "priceCents": 1999,
    "imageKey": "image-key",
    "published": true
  }
}
```

---

## Testing Your API

### Using curl

#### Test Health Endpoints
```bash
# Test root endpoint
curl http://localhost:8787/

# Test API health
curl http://localhost:8787/api/health
```

#### Test Products Endpoints
```bash
# Get all products (replace with actual tenantId)
curl "http://localhost:8787/api/products?tenantId=your-tenant-id"

# Get single product (replace with actual product ID)
curl http://localhost:8787/api/products/product-id

# Create a new product
curl -X POST http://localhost:8787/api/products \
  -H "Content-Type: application/json" \
  -d '{
    "tenantId": "your-tenant-id",
    "title": "Test Product",
    "priceCents": 1999,
    "imageKey": "test-image",
    "published": true
  }'
```

### Using Browser
Simply navigate to:
- `http://localhost:8787/` - Root health check
- `http://localhost:8787/api/health` - API health check

### Using Postman/Insomnia
Import the endpoints above with the base URL `http://localhost:8787`

---

## Error Responses

All endpoints may return these error responses:

**500 Internal Server Error:**
```json
{
  "error": "Internal server error"
}
```

---

## Development Notes

- The server runs on `http://localhost:8787` during development
- All endpoints support CORS
- Request/response logging is enabled
- The API uses Hono framework with Cloudflare Workers
- Database operations use Drizzle ORM with D1 database
