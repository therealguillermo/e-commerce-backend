# Shop Edge - Multi-Tenant E-commerce API

A production-ready, multi-tenant e-commerce API built with **Hono + D1 + Cloudflare Workers**. Features complete tenant isolation, public read access for products/categories, authenticated write operations, and comprehensive security for building scalable e-commerce platforms.

## 🚀 Key Features

### **Multi-Tenant Architecture**
- **🏢 Tenant Isolation**: Complete data separation between tenants
- **🔐 JWT Authentication**: Secure token-based authentication
- **👥 Role-Based Access**: Owner, admin, and staff roles
- **🛡️ Cross-Tenant Protection**: Users can only access their own data

### **E-commerce Security Model**
- **📖 Public Read Access**: Products and categories readable without authentication (for frontend display)
- **✏️ Authenticated Write**: All create/update/delete operations require authentication
- **🏪 Store Isolation**: Each tenant operates their own independent store
- **🔒 Data Ownership**: Users can only modify data they own

### **Category Management**
- **📁 Auto-Creation**: Every new site automatically gets a "Main" category
- **🎯 Required Categories**: Every product must have exactly one category (enforced at database level)
- **🔄 Smart Defaults**: Products automatically default to "Main" category if not specified
- **✨ Flexible Assignment**: Products can be easily moved between categories

### **Orders & Payments**
- **🛒 Frontend Cart**: Cart managed in browser localStorage (no backend cart tables)
- **💰 Secure Pricing**: All prices calculated server-side from database to prevent manipulation
- **💳 Stripe Integration**: Payment processing via Stripe PaymentIntents with direct fetch API
- **📦 Order Management**: Complete order lifecycle (pending → processing → shipped → delivered)
- **🔄 Inventory Tracking**: Automatic inventory updates on order creation and cancellation
- **🔐 Price Locking**: Prices locked at order creation time in order_items table

### **Technical Features**
- **🏗️ Hono Framework**: Fast, lightweight web framework with OpenAPI
- **📚 Auto-Generated Docs**: Swagger UI with interactive API exploration
- **✅ Type Safety**: End-to-end TypeScript with Zod validation
- **🗄️ Drizzle ORM**: Type-safe database operations with SQLite (D1)
- **🌐 Edge Computing**: Global performance with Cloudflare Workers
- **🧪 Comprehensive Testing**: Full test coverage with Vitest
- **🛠️ Developer Tools**: Hot reload, database studio, and testing UI

## 🛠 Complete Tech Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Runtime** | Cloudflare Workers | Edge computing platform |
| **Framework** | Hono | Fast, lightweight web framework |
| **Validation** | Zod + @hono/zod-validator | Runtime type safety and validation |
| **Documentation** | OpenAPI 3.0 + Swagger UI | Auto-generated API documentation |
| **Testing** | Vitest + Miniflare | Fast testing with Cloudflare Workers simulation |
| **Database** | Cloudflare D1 (SQLite) | Serverless SQLite database |
| **ORM** | Drizzle ORM | Type-safe database operations |
| **Storage** | Cloudflare R2 | Object storage for assets |
| **Cache** | Cloudflare KV | Key-value store for tenant data |
| **Payments** | Stripe | Payment processing via PaymentIntents |
| **Language** | TypeScript | End-to-end type safety |
| **Build** | esbuild | Fast bundling and compilation |
| **Deployment** | Wrangler CLI | Cloudflare Workers deployment |

## 📋 Prerequisites

Before getting started, ensure you have:

1. **Node.js** (v18 or later) - [Download here](https://nodejs.org/)
2. **npm** or **yarn** - Package manager
3. **Cloudflare account** - [Sign up here](https://dash.cloudflare.com/sign-up)
4. **Git** - Version control (optional but recommended)

> **Note**: The setup script will automatically install Wrangler CLI if not present.

## 🚀 Quick Start

### Option 1: Automated Setup (Recommended)

The fastest way to get started is with our automated setup script:

```bash
# Clone the repository (if not already done)
git clone <your-repo-url>
cd shop-edge

# Run the automated setup script
./scripts/start.sh setup

# Start development server
./scripts/start.sh dev
```

This will:
- ✅ Install all dependencies
- ✅ Set up Wrangler CLI
- ✅ Create your D1 database
- ✅ Apply database migrations
- ✅ Start the development server

### Option 2: Manual Setup

If you prefer to set up manually or need to troubleshoot:

#### 1. Install Dependencies

```bash
npm install
```

#### 2. Install Wrangler CLI (if not already installed)

```bash
npm install -g wrangler
```

#### 3. Login to Cloudflare

```bash
wrangler login
```

#### 4. Create Local Database

```bash
# Create a local D1 database
wrangler d1 create shop-edge-db

# This will output a database ID - update your wrangler.toml with this ID
```

#### 5. Run Database Migrations

```bash
# Generate migration files from your schema
npm run db:generate

# Apply migrations to your local database
npm run db:migrate
```

#### 6. Start Development Server

```bash
npm run dev
```

This will start the development server at `http://localhost:8787`

## 🎯 Development Workflow

Once set up, your typical development workflow will be:

1. **Start Development**: `./scripts/start.sh dev`
2. **Make Changes**: Edit code in `src/` directory
3. **Database Changes**: Update `src/db/schema.ts` → `./scripts/start.sh db:generate` → `./scripts/start.sh db:migrate`
4. **Test Changes**: Visit `http://localhost:8787`
5. **Deploy**: `./scripts/start.sh deploy`

## 📜 Available Scripts

### Development Scripts

- `./scripts/start.sh setup` - Initial project setup (first time only)
- `./scripts/start.sh dev` - Start development server
- `./scripts/start.sh build` - Build project for production
- `./scripts/start.sh clean` - Clean build artifacts

### Database Scripts

- `./scripts/start.sh db:generate` - Generate migrations from schema
- `./scripts/start.sh db:migrate` - Apply database migrations
- `./scripts/start.sh db:studio` - Open database management UI
- `./scripts/start.sh db:reset` - Reset database (WARNING: deletes all data)
- `./scripts/start.sh db:seed` - Add sample data to database
- `./scripts/start.sh db:status` - Show database status

### Deployment Scripts

- `./scripts/start.sh deploy` - Deploy to Cloudflare Workers
- `./scripts/start.sh preview` - Create preview deployment
- `./scripts/start.sh status` - Show deployment status
- `./scripts/start.sh logs` - Show deployment logs

### Testing Scripts

- `npm test` - Run all tests with Vitest
- `npm run test:ui` - Run tests with interactive UI
- `npm run test:run` - Run tests once (CI mode)
- `npm run test:coverage` - Run tests with coverage report

### NPM Scripts (Alternative)

- `npm run dev` - Start development server with hot reload
- `npm run deploy` - Deploy to Cloudflare Workers
- `npm run db:generate` - Generate database migrations from schema
- `npm run db:migrate` - Apply migrations to database
- `npm run db:studio` - Open Drizzle Studio for database management
- `npm run build` - Build the project for production

## 🔌 Complete API Endpoints

### **Health & Status**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `GET` | `/` | Basic health check with timestamp | ❌ No |
| `GET` | `/api/health` | Detailed API health status | ❌ No |

### **Authentication**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/auth/login` | Login with email/password | ❌ No |
| `POST` | `/api/auth/refresh` | Refresh access token | ❌ No |
| `POST` | `/api/auth/logout` | Logout (client-side token invalidation) | ✅ Yes |
| `GET` | `/api/auth/me` | Get current user info | ✅ Yes |
| `POST` | `/api/auth/change-password` | Change user password | ✅ Yes |

### **Tenant Management**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/tenants/register` | Register new tenant and owner user | ❌ No |
| `GET` | `/api/tenants/{id}` | Get tenant information | ✅ Yes |
| `PUT` | `/api/tenants/{id}` | Update tenant information (owner only) | ✅ Yes |
| `GET` | `/api/tenants/{id}/users` | List tenant users (admin/owner only) | ✅ Yes |
| `POST` | `/api/tenants/{id}/users` | Create tenant user (admin/owner only) | ✅ Yes |
| `GET` | `/api/tenants/{id}/tax-settings` | Get tax settings | ✅ Yes |
| `PUT` | `/api/tenants/{id}/tax-settings` | Update tax settings | ✅ Yes |
| `GET` | `/api/tenants/{id}/payment-settings` | Get payment settings | ✅ Yes |
| `PUT` | `/api/tenants/{id}/payment-settings` | Update payment settings | ✅ Yes |

### **Site Management**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/sites` | Create new site | ✅ Yes |
| `GET` | `/api/sites` | List all sites for tenant | ✅ Yes |
| `GET` | `/api/sites/{id}` | Get specific site | ✅ Yes |
| `PUT` | `/api/sites/{id}` | Update site | ✅ Yes |
| `DELETE` | `/api/sites/{id}` | Delete site | ✅ Yes |

### **Products API (Public Read, Authenticated Write)**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `GET` | `/api/products` | Get all products for a tenant | ❌ **Public** |
| `GET` | `/api/products/{id}` | Get specific product | ❌ **Public** |
| `POST` | `/api/products` | Create new product | ✅ Yes |
| `PUT` | `/api/products/{id}` | Update product | ✅ Yes |
| `DELETE` | `/api/products/{id}` | Delete product | ✅ Yes |

### **Categories API (Public Read, Authenticated Write)**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `GET` | `/api/categories` | Get all categories for a site | ❌ **Public** |
| `GET` | `/api/categories/{id}` | Get specific category | ❌ **Public** |
| `GET` | `/api/categories/hierarchy/{siteId}` | Get category hierarchy tree | ❌ **Public** |
| `POST` | `/api/categories` | Create new category | ✅ Yes |
| `PUT` | `/api/categories/{id}` | Update category | ✅ Yes |
| `DELETE` | `/api/categories/{id}` | Delete category | ✅ Yes |

### **Images API**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/images` | Upload image | ✅ Yes |
| `GET` | `/api/images` | List images for tenant/site | ✅ Yes |
| `GET` | `/api/images/raw/{id}` | Get raw image bytes (public) | ❌ **Public** |
| `DELETE` | `/api/images/{id}` | Delete image (if not referenced) | ✅ Yes |

### **Inventory API (Authenticated)**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `GET` | `/api/inventory` | List inventory records | ✅ Yes |
| `GET` | `/api/inventory/{productId}` | Get inventory for product | ✅ Yes |
| `POST` | `/api/inventory` | Create inventory record | ✅ Yes |
| `PUT` | `/api/inventory/{productId}` | Update inventory record | ✅ Yes |

### **Showcases API**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `GET` | `/api/showcases` | Get showcase by site ID | ❌ **Public** |
| `GET` | `/api/showcases/{id}` | Get showcase by ID | ❌ **Public** |
| `POST` | `/api/showcases` | Create showcase | ✅ Yes |
| `PUT` | `/api/showcases/{id}` | Update showcase | ✅ Yes |
| `DELETE` | `/api/showcases/{id}` | Delete showcase | ✅ Yes |

### **Orders API (Authenticated)**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/orders` | Create new order (with optional Stripe PaymentIntent) | ✅ Yes |
| `GET` | `/api/orders/{id}` | Get single order with items | ✅ Yes |
| `GET` | `/api/orders` | List orders (filtered by tenant/site) | ✅ Yes |
| `PUT` | `/api/orders/{id}/status` | Update order status (admin/owner only) | ✅ Yes |
| `POST` | `/api/orders/{id}/cancel` | Cancel order and restore inventory | ✅ Yes |

### **Payments API (Authenticated)**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/orders/{id}/payments/confirm` | Confirm payment with Stripe | ❌ No |
| `POST` | `/api/orders/{id}/payments/mock` | Mock payment (dev only) | ❌ No |

### **Tenant Finance API (Authenticated)**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/finance/tenants/{tenantId}/account` | Create/get Stripe connected account | ✅ Yes (admin/owner) |
| `GET` | `/api/finance/tenants/{tenantId}/account` | Get Stripe account info | ✅ Yes (admin/owner) |
| `POST` | `/api/finance/tenants/{tenantId}/account/onboarding-link` | Generate onboarding link | ✅ Yes (admin/owner) |
| `GET` | `/api/finance/tenants/{tenantId}/financials` | Get financial snapshot | ✅ Yes (admin/owner) |
| `POST` | `/api/finance/tenants/{tenantId}/payouts` | Create payout | ✅ Yes (admin/owner) |

### **Site Builder API (Authenticated)**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `GET` | `/api/sites/{siteId}/config` | Get site configuration | ✅ Yes |
| `PUT` | `/api/sites/{siteId}/config` | Update site configuration | ✅ Yes |
| `POST` | `/api/sites/{siteId}/builder/chat` | AI-powered site config generation | ✅ Yes |
| `GET` | `/api/sites/{siteId}/builder/preview` | SSE preview stream | ✅ Yes |
| `GET` | `/sites/{siteId}/*` | Public storefront rendering | ❌ **Public** |

### **Webhooks**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/webhooks/stripe` | Stripe webhook handler | ❌ No (signed) |

### **Documentation & Testing**
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `GET` | `/api/docs` | Interactive Swagger UI | ❌ No |
| `GET` | `/api/doc` | OpenAPI JSON specification | ❌ No |

## 🎯 Complete Template Features

### **Request/Response Validation** ✅
- **Zod Schemas**: Runtime type safety for all API endpoints
- **Automatic Validation**: Invalid requests are rejected with clear error messages
- **Type Safety**: End-to-end TypeScript with validated data

### **Interactive API Documentation** 📚
- **Swagger UI**: Visit `http://localhost:8787/api/docs` for interactive documentation
- **OpenAPI 3.0**: Auto-generated specification at `/api/doc`
- **Test Endpoints**: Try API calls directly in the browser

### **Comprehensive Testing** 🧪
- **Vitest Framework**: Fast testing with Cloudflare Workers simulation
- **Full Coverage**: All endpoints tested with various scenarios
- **Interactive UI**: Run `npm run test:ui` for visual test interface

### **Development Tools** 🛠️
- **Hot Reload**: Instant feedback during development
- **Database Studio**: Visual database management with Drizzle Studio
- **API Testing**: Interactive HTML interface for endpoint testing

### Example API Usage

```bash
# Health check
curl http://localhost:8787/

# View interactive API documentation
open http://localhost:8787/api/docs

# Run tests
npm test

# Run tests with UI
npm run test:ui

# Get products for a tenant
curl "http://localhost:8787/api/products?tenantId=tenant-1"

# Create a new product (with validation)
# categoryId is optional - defaults to "Main" category if omitted
curl -X POST http://localhost:8787/api/products \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "siteId": "site-uuid",
    "slug": "sample-product",
    "title": "Sample Product",
    "description": "Product description",
    "categoryId": "category-uuid"
  }'
```

## 🗄️ Database Schema

### **Platform Layer (Multi-Tenant Foundation)**
| Table | Purpose | Key Fields |
|-------|---------|------------|
| `tenants` | Tenant isolation | `id`, `name`, `createdAt` |
| `users` | User management | `id`, `tenantId`, `email`, `role`, `passwordHash` |
| `sites` | Site management | `id`, `tenantId`, `slug`, `title`, `url` |

### **Catalog Layer (E-commerce Data)**
| Table | Purpose | Key Fields |
|-------|---------|------------|
| `categories` | Product categories | `id`, `tenantId`, `siteId`, `slug`, `name`, `parentId` |
| `products` | Product catalog | `id`, `tenantId`, `siteId`, `categoryId` (required), `slug`, `title`, `description`, `status`, `priceAmountCents`, `currencyCode`, `sku` |
| `product_images` | Product images | `id`, `tenantId`, `siteId`, `productId`, `url`, `alt` |
| `inventory` | Stock management | `id`, `tenantId`, `siteId`, `productId`, `quantity`, `safetyStock` |

### **Orders & Payments Layer**
| Table | Purpose | Key Fields |
|-------|---------|------------|
| `orders` | Order records | `id`, `tenantId`, `siteId`, `userId`, `orderNumber`, `status`, `paymentStatus`, `stripePaymentIntentId`, `totalCents`, `customerEmail` |
| `order_items` | Order line items | `id`, `orderId`, `productId`, `quantity`, `unitPriceCents`, `totalPriceCents`, `productTitle` |

**Important**: Every product must have exactly one category. Products automatically default to the "Main" category if no category is specified during creation.

### **Security Features**
- **Tenant Isolation**: All tables include `tenantId` for data separation
- **Foreign Key Constraints**: Proper referential integrity
- **Unique Constraints**: Prevent duplicate slugs within tenant/site scope
- **Role-Based Access**: User roles (owner, admin, staff) for authorization

## 🔒 Security Model

### **Public Read Access (No Authentication Required)**
- **Products**: Anyone can browse and view products for frontend display
- **Categories**: Anyone can browse and view categories for frontend display
- **Perfect for E-commerce**: Customers can browse stores without authentication

### **Authenticated Write Operations (Authentication + Ownership Required)**
- **Product Management**: Only authenticated users can create/update/delete products
- **Category Management**: Only authenticated users can create/update/delete categories
- **Tenant Isolation**: Users can only modify data from their own tenant
- **Cross-Tenant Protection**: Users cannot access or modify other tenants' data

### **Authentication Flow**
1. **Registration**: Create tenant and user account
2. **Login**: Receive JWT token with tenant information
3. **API Calls**: Include JWT token in Authorization header
4. **Automatic Filtering**: All queries automatically filtered by user's tenant
5. **Ownership Validation**: Users can only modify data they own

### **Example Security Test**
```bash
# ✅ Public read access (works without auth)
curl "http://localhost:8787/api/products?tenantId=tenant-123"

# ❌ Write operations require authentication
curl -X POST http://localhost:8787/api/products \
  -H "Content-Type: application/json" \
  -d '{"title": "New Product"}'
# Returns: {"error": "Authorization header missing or invalid"}

# ✅ Authenticated write (works with valid token)
curl -X POST http://localhost:8787/api/products \
  -H "Authorization: Bearer <jwt-token>" \
  -H "Content-Type: application/json" \
  -d '{"title": "New Product", "siteId": "site-123"}'
```

## 🔄 Development Workflow

### Schema Changes
1. **Edit schema** in `src/db/schema.ts`
2. **Generate migrations**: `./scripts/start.sh db:generate`
3. **Apply migrations**: `./scripts/start.sh db:migrate`
4. **Test changes**: `./scripts/start.sh dev`

### Code Changes
1. **Edit code** in `src/` directory
2. **Test locally**: `./scripts/start.sh dev`
3. **Deploy**: `./scripts/start.sh deploy`

### Database Management
- **View data**: `./scripts/start.sh db:studio`
- **Add sample data**: `./scripts/start.sh db:seed`
- **Reset database**: `./scripts/start.sh db:reset` (⚠️ destructive)

## ⚙️ Environment Configuration

The following Cloudflare bindings are configured in `wrangler.toml`:

| Binding | Type | Purpose | Usage |
|---------|------|---------|-------|
| `DB` | D1 Database | Main application data | Structured data (tenants, products, orders) |
| `TENANT_KV` | KV Namespace | Tenant-specific data | Caching, session data |
| `ASSETS` | R2 Bucket | File storage | Product images, static assets |

### Stripe Configuration
For payment processing, configure Stripe API keys in `wrangler.toml`:

```toml
[vars]
STRIPE_SECRET_KEY = "sk_test_..."        # Stripe secret key
STRIPE_WEBHOOK_SECRET = "whsec_..."      # Webhook signing secret
```

**Note**: Orders can be created without Stripe configured (they'll have `paymentStatus: 'unpaid'`). Stripe integration is optional and used for payment processing.

### Local Development
- All bindings are automatically configured for local development
- D1 database is created automatically during setup
- KV and R2 are simulated locally by Wrangler

## 📁 Project Structure

```
shop-edge/
├── scripts/                    # Development automation scripts
│   ├── start.sh               # Master development script
│   ├── setup.sh               # Initial project setup
│   ├── dev.sh                 # Development server
│   ├── db.sh                  # Database management
│   └── deploy.sh              # Deployment automation
├── src/                       # Source code
│   ├── db/
│   │   └── schema.ts          # Database schema definitions
│   ├── lib/
│   │   ├── database/          # Database connection utilities
│   │   ├── validation/       # Zod schemas for validation
│   │   └── images/            # Image handling utilities
│   ├── auth/                  # Authentication & authorization
│   │   ├── routes/            # Auth API routes
│   │   ├── middleware/        # Auth middleware
│   │   ├── helpers/          # Auth helper functions
│   │   └── utils/            # Auth utilities (JWT, password)
│   ├── tenants/               # Tenant management
│   │   └── routes/            # Tenant & settings routes
│   ├── sites/                 # Site management
│   ├── products/              # Product management
│   ├── catagories/            # Category management
│   ├── images/                # Image upload/management
│   ├── inventory/             # Inventory management
│   ├── showcases/             # Image showcase management
│   ├── orders/                # Order management
│   │   ├── routes/            # Order API routes
│   │   └── helpers/           # Order processing helpers
│   ├── payments/              # Payment processing
│   │   ├── routes/            # Payment & finance routes
│   │   └── services/          # Stripe service wrapper
│   ├── siteBuilder/           # Site builder & storefront
│   │   ├── routes/            # Config, chat, preview, storefront
│   │   ├── services/          # AI & config services
│   │   └── renderer/          # HTML rendering
│   ├── test/                  # Test files
│   ├── types/                  # TypeScript type definitions
│   └── index.ts               # Main application entry point
├── drizzle/                   # Database migrations
├── dist/                      # Build output (generated)
├── package.json               # Dependencies and scripts
├── wrangler.toml             # Cloudflare Workers configuration
├── drizzle.config.ts         # Drizzle ORM configuration
└── README.md                 # This file
```

### Key Files
- **`scripts/`** - Comprehensive development automation
- **`src/db/schema.ts`** - Database schema with Drizzle ORM
- **`src/routes/`** - API route handlers
- **`wrangler.toml`** - Cloudflare Workers configuration

## 🔧 Troubleshooting

### Common Issues

#### Database Issues
- **Problem**: Database not found
  - **Solution**: Run `./scripts/start.sh setup` to create database
- **Problem**: Migration errors
  - **Solution**: Check schema syntax, run `./scripts/start.sh db:status`
- **Problem**: Data not showing
  - **Solution**: Use `./scripts/start.sh db:studio` to inspect database

#### Development Server Issues
- **Problem**: Server won't start
  - **Solution**: Check authentication with `wrangler whoami`
  - **Solution**: Verify dependencies with `npm install`
- **Problem**: Database connection errors
  - **Solution**: Ensure database exists with `./scripts/start.sh db:status`

#### Deployment Issues
- **Problem**: Deployment fails
  - **Solution**: Check Cloudflare Workers is enabled on your account
  - **Solution**: Verify authentication with `wrangler whoami`
- **Problem**: Build errors
  - **Solution**: Check TypeScript compilation with `npm run build`

### Getting Help
- Check the [Cloudflare Workers documentation](https://developers.cloudflare.com/workers/)
- Review [Drizzle ORM documentation](https://orm.drizzle.team/)
- Use `./scripts/start.sh help` for available commands
