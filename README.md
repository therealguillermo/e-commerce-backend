# Shop Edge - Complete Backend API Template

A production-ready, comprehensive backend API template built with **Hono + Chanfana + D1 + Vitest**. Features complete validation, testing, documentation, and development tooling for building scalable e-commerce APIs.

## 🚀 Complete Template Features

- **🏗️ Hono Framework**: Fast, lightweight web framework with middleware support
- **📚 OpenAPI Documentation**: Auto-generated API docs with Swagger UI
- **✅ Request/Response Validation**: Runtime type safety with Zod schemas
- **🧪 Comprehensive Testing**: Full test coverage with Vitest
- **🗄️ Type-Safe Database**: Drizzle ORM with SQLite (D1) for reliable data management
- **🌐 Global Performance**: Built on Cloudflare Workers for edge computing
- **🛠️ Developer Experience**: Complete tooling with hot reload, testing UI, and database studio
- **📖 Interactive Documentation**: Swagger UI for API exploration
- **🔒 Production Ready**: Built-in error handling, validation, and monitoring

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

### Health & Status
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/` | Basic health check with timestamp |
| `GET` | `/api/health` | Detailed API health status |

### Products API (Full CRUD)
| Method | Endpoint | Description | Parameters |
|--------|----------|-------------|------------|
| `GET` | `/api/products` | Get all products for a tenant | `tenantId` (query), `limit`, `offset` |
| `GET` | `/api/products/{id}` | Get a specific product | `id` (path) |
| `POST` | `/api/products` | Create a new product | JSON body (validated) |
| `PUT` | `/api/products/{id}` | Update a product | JSON body (validated) |
| `DELETE` | `/api/products/{id}` | Delete a product | `id` (path) |

### Documentation & Testing
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/docs` | Interactive Swagger UI |
| `GET` | `/api/doc` | OpenAPI JSON specification |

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
curl -X POST http://localhost:8787/api/products \
  -H "Content-Type: application/json" \
  -d '{
    "tenantId": "tenant-1",
    "title": "Sample Product",
    "priceCents": 1999,
    "published": true
  }'
```

## 🗄️ Database Schema

### Tenants Table
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | `text` | Primary Key | Unique tenant identifier |
| `subdomain` | `text` | Unique, Not Null | Tenant subdomain (e.g., "demo") |
| `name` | `text` | - | Display name for the tenant |
| `plan` | `text` | Default: "free" | Subscription plan level |
| `createdAt` | `integer` | Default: current timestamp | Unix timestamp of creation |

### Products Table
| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | `text` | Primary Key | Unique product identifier |
| `tenantId` | `text` | Foreign Key, Not Null | References tenants.id |
| `title` | `text` | Not Null | Product name/title |
| `priceCents` | `integer` | Not Null | Price in cents (e.g., 1999 = $19.99) |
| `imageKey` | `text` | Optional | R2 object key for product image |
| `published` | `boolean` | Default: true | Whether product is visible to customers |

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
| `DB` | D1 Database | Main application data | Structured data (tenants, products) |
| `TENANT_KV` | KV Namespace | Tenant-specific data | Caching, session data |
| `ASSETS` | R2 Bucket | File storage | Product images, static assets |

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
│   │   └── db.ts              # Database connection utilities
│   ├── routes/
│   │   └── products.ts        # Product API routes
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
