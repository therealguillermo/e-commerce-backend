# Site Builder

The Site Builder module provides a comprehensive system for creating, managing, and rendering dynamic e-commerce storefronts using a declarative JSON configuration format. It includes AI-powered site generation, live preview capabilities, and server-side HTML rendering.

## Overview

The Site Builder allows tenants to:
- Define site layouts, pages, and sections using a structured `SiteConfig` JSON schema
- Use AI chat interface to generate and modify site configurations
- Preview changes in real-time via Server-Sent Events (SSE)
- Render public-facing storefronts from configuration
- Customize themes, typography, colors, headers, footers, and content sections

## Architecture

```
src/siteBuilder/
├── builderSchema.ts          # TypeScript type definitions for SiteConfig
├── schema.zod.ts             # Zod validation schemas for runtime validation
├── templates.ts               # Pre-built site configuration templates
├── middleware/
│   └── rateLimit.ts          # Rate limiting middleware for AI endpoints
├── routes/
│   ├── config.ts             # GET/PUT site configuration endpoints
│   ├── chat.ts               # AI chat endpoint for generating configs
│   ├── preview.ts            # SSE endpoint for live preview updates
│   └── storefront.ts         # Public storefront rendering routes
├── services/
│   ├── ai.ts                 # OpenAI integration for AI-powered config generation
│   └── siteConfig.ts         # Database operations for site configurations
└── renderer/
    └── html/
        ├── index.ts          # Main page rendering function
        ├── header.ts         # Header component rendering
        ├── footer.ts         # Footer component rendering
        ├── sections.ts       # Section type rendering implementations
        ├── styles.ts         # Style attribute rendering utilities
        ├── sanitize.ts       # HTML sanitization for security
        └── utils.ts          # Utility functions (image URLs, HTML escaping)
```

## API Endpoints

### Configuration Management

#### `GET /api/sites/{siteId}/config`
Retrieves the SiteConfig for a given site.

**Authentication:** Required (tenant-scoped)

**Parameters:**
- `siteId` (path, UUID): The site identifier

**Response:**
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

**Behavior:**
- Returns the stored configuration from `site_settings.config`
- If no configuration exists, returns a default template (`minimalStoreTemplate()`)
- Validates configuration against Zod schema before returning
- Verifies site ownership (tenant isolation)

**Error Responses:**
- `403`: Site does not belong to tenant
- `500`: Internal server error

---

#### `PUT /api/sites/{siteId}/config`
Updates the SiteConfig for a given site.

**Authentication:** Required (tenant-scoped)

**Parameters:**
- `siteId` (path, UUID): The site identifier

**Request Body:** Complete `SiteConfig` object (validated with Zod)

**Response:**
```json
{
  "config": { ... } // Updated SiteConfig
}
```

**Behavior:**
- Validates entire configuration using Zod schema
- Creates `site_settings` record if it doesn't exist
- Updates existing `site_settings.config` if record exists
- Stores configuration as JSON in database

**Error Responses:**
- `400`: Validation error - invalid SiteConfig structure
- `403`: Site does not belong to tenant
- `500`: Internal server error

---

### AI Chat Interface

#### `POST /api/sites/{siteId}/builder/chat`
AI-powered endpoint for generating and modifying site configurations using natural language prompts.

**Authentication:** Required (tenant-scoped)

**Rate Limiting:** 10 requests per minute per user/IP

**Parameters:**
- `siteId` (path, UUID): The site identifier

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

**Response:**
```json
{
  "config": { ... }, // Complete updated SiteConfig
  "message": "Added testimonials section after hero section",
  "reasoning": "Created new testimonials section while preserving all existing sections"
}
```

**Behavior:**
1. Verifies site ownership
2. Retrieves current SiteConfig
3. Fetches site metadata (product count, category count) for context
4. Calls OpenAI API (GPT-4o) with:
   - Enhanced system prompt with full schema documentation
   - Current configuration (or summary if large)
   - User prompt and conversation history
   - Site metadata
5. Parses and validates AI response
6. Retries up to 2 times if validation fails
7. Saves updated configuration
8. Broadcasts update to SSE preview clients

**AI Configuration:**
- Model: `gpt-4o`
- Response format: JSON object
- Temperature: 0.4 (deterministic)
- Includes retry logic with validation error feedback

**Error Responses:**
- `400`: Invalid prompt or AI returned invalid configuration
- `403`: Site does not belong to tenant
- `429`: Rate limit exceeded
- `500`: AI service error or missing `OPENAI_API_KEY`

**Dependencies:**
- Requires `OPENAI_API_KEY` environment variable
- Uses products and categories tables for site metadata

---

### Live Preview

#### `GET /api/sites/{siteId}/builder/preview`
Server-Sent Events (SSE) endpoint for real-time configuration updates.

**Authentication:** Required (supports token query parameter for EventSource compatibility)

**Parameters:**
- `siteId` (path, UUID): The site identifier
- `token` (query, optional): Access token for EventSource compatibility

**Response:** `text/event-stream`

**Event Types:**
- `initial`: Initial configuration sent on connection
- `config-updated`: Broadcast when configuration changes (via chat/config endpoints)
- `ping`: Keep-alive ping every 30 seconds

**Event Format:**
```
data: {"type":"initial","config":{...},"timestamp":1234567890}

data: {"type":"config-updated","config":{...},"timestamp":1234567890}

data: {"type":"ping","timestamp":1234567890}
```

**Behavior:**
- Sends initial configuration immediately upon connection
- Registers connection for broadcast updates
- Sends periodic pings to keep connection alive
- Cleans up on disconnect

**Limitations:**
- Currently uses in-memory connection store (single instance)
- For production with multiple instances, use Cloudflare Durable Objects or KV

**Error Responses:**
- `401`: Authentication required
- `403`: Site does not belong to tenant

---

### Public Storefront

#### `GET /sites/{siteId}/*`
Public route for rendering storefront pages (no authentication required).

**Parameters:**
- `siteId` (path, UUID): The site identifier
- `*` (path): Page path (e.g., `/`, `/shop`, `/about`)

**Response:** `text/html` - Fully rendered HTML page

**Behavior:**
1. Looks up site in database to get `tenantId`
2. Retrieves SiteConfig for the site
3. Finds page matching the requested path
4. Renders complete HTML page with:
   - Header (from config.header)
   - Page sections (from page.sections)
   - Footer (from config.footer)
   - Inline CSS styles based on theme
   - Client-side JavaScript for dynamic sections (product listings, category navs)

**Page Matching:**
- Exact path match: `/shop` matches page with `path: "/shop"`
- Root path: Empty path or `/` matches page with `path: "/"`

**Error Responses:**
- `404`: Site not found or page not found
- `500`: Internal server error

**Redirects:**
- `GET /sites/{siteId}` → `GET /sites/{siteId}/`

---

## Data Models

### SiteConfig

The core configuration object that defines the entire site structure.

```typescript
{
  version: 1,                    // Schema version (always 1)
  theme: "light" | "dark" | "minimal" | "bold",
  colors?: {
    primary?: string,           // Hex color
    secondary?: string,
    accent?: string,
    background?: string,
    foreground?: string
  },
  typography?: {
    headingFont?: FontToken,
    bodyFont?: FontToken,
    baseFontSize?: "sm" | "md" | "lg"
  },
  header: HeaderConfig,         // Required
  footer: FooterConfig,         // Required
  pages: PageConfig[]           // Required, at least one page
}
```

### PageConfig

Defines a single page with its sections.

```typescript
{
  id: UUID,                     // Required
  path: string,                 // Required (e.g., "/", "/shop")
  title: string,                // Required
  seo?: {
    title?: string,
    metaDescription?: string,
    noIndex?: boolean
  },
  layout?: {
    maxWidth?: "full" | "wide" | "narrow",
    background?: SectionBackground
  },
  sections: SectionConfig[]   // Required
}
```

### Section Types

The system supports 15 section types:

1. **Hero** (`kind: "hero"`) - Hero banners with headings, buttons, images
2. **Showcase** (`kind: "showcase"`) - Product showcases
3. **Product Listing** (`kind: "productListing"`) - Dynamic product grids/lists
4. **Category Navigation** (`kind: "categoryNav"`) - Category navigation menus
5. **Feature List** (`kind: "featureList"`) - Feature/item lists
6. **Image Gallery** (`kind: "imageGallery"`) - Image galleries
7. **Testimonials** (`kind: "testimonials"`) - Customer testimonials
8. **Rich Text** (`kind: "richText"`) - Markdown/HTML content
9. **Call to Action** (`kind: "callToAction"`) - CTA sections with buttons
10. **Newsletter Signup** (`kind: "newsletterSignup"`) - Email signup forms
11. **Contact Form** (`kind: "contactForm"`) - Custom contact forms
12. **Custom HTML** (`kind: "customHtml"`) - Raw HTML (sanitized)
13. **Row** (`kind: "row"`) - Horizontal layout container
14. **Column** (`kind: "column"`) - Vertical layout container
15. **Sidebar Layout** (`kind: "sidebarLayout"`) - Sidebar + main content layout

All sections extend `BaseSection`:
```typescript
{
  id: UUID,                     // Required
  visible?: boolean,           // Default: true
  style?: SectionStyle,
  anchorId?: string             // For in-page anchors
}
```

### Responsive Values

Many properties support responsive breakpoints:
- Single value: `"center"`
- Responsive object: `{ mobile: "left", tablet: "center", desktop: "center" }`

Breakpoints: `mobile`, `tablet`, `desktop`

## Dependencies

### Internal Dependencies

- **Database (`src/lib/database/db.ts`)**: Database connection
- **Schema (`src/db/schema.ts`)**: 
  - `sites` table - Site records
  - `site_settings` table - SiteConfig storage
  - `products` table - Product data for listings
  - `categories` table - Category data for navigation
- **Auth (`src/auth/middleware/auth.ts`)**: 
  - `authMiddleware` - Authentication verification
  - `enforceTenantIsolation` - Tenant-scoped access control
- **Images (`src/images`)**: Image URL resolution

### External Dependencies

- **OpenAI API**: For AI-powered config generation (requires `OPENAI_API_KEY`)
- **Zod**: Runtime schema validation
- **Hono**: Web framework and routing
- **Drizzle ORM**: Database queries

### Environment Variables

- `OPENAI_API_KEY`: Required for AI chat endpoint

## Services

### `siteConfig.ts`

Database operations for SiteConfig management.

**Functions:**
- `getSiteConfig(env, siteId, tenantId)`: Retrieves config, returns default template if missing
- `updateSiteConfig(env, siteId, tenantId, config)`: Validates and saves config
- `verifySiteOwnership(env, siteId, tenantId)`: Checks site ownership

**Storage:**
- Config stored in `site_settings.config` (JSON column)
- One `site_settings` record per site (unique constraint on `siteId`)

### `ai.ts`

AI service for generating SiteConfig from natural language prompts.

**Functions:**
- `generateSiteConfig(context, env, retryCount, maxRetries)`: Main AI generation function

**Features:**
- Enhanced system prompt with full schema documentation
- Config summarization for large configs (saves tokens)
- Retry logic with validation error feedback
- UUID preservation when modifying existing configs
- Conversation history support

**AI Prompt Structure:**
1. System prompt: Schema documentation, examples, critical rules
2. User prompt: Current config (or summary), user request, site metadata
3. Response parsing: Extracts SiteConfig from JSON response
4. Validation: Validates with Zod, retries on failure

## Renderer

### HTML Rendering Pipeline

1. **Page Rendering** (`renderer/html/index.ts`):
   - Renders complete HTML document
   - Includes header, footer, sections
   - Injects inline CSS based on theme
   - Adds client-side context script

2. **Section Rendering** (`renderer/html/sections.ts`):
   - Dispatches to section-specific renderers
   - Handles visibility filtering
   - Applies section styles
   - Renders nested sections (rows, columns, sidebars)

3. **Component Rendering**:
   - `header.ts`: Header with navigation, logo, search, cart
   - `footer.ts`: Footer with columns, social links, newsletter

4. **Style Rendering** (`renderer/html/styles.ts`):
   - Converts design tokens to CSS
   - Maps color tokens to actual colors
   - Handles responsive values (simplified - full responsive needs media queries)

5. **Security** (`renderer/html/sanitize.ts`):
   - Sanitizes CustomHtml sections
   - Removes script tags, event handlers, dangerous URLs
   - Basic allowlist-based sanitization (production should use DOMPurify)

### Dynamic Sections

Some sections require client-side JavaScript for dynamic content:

- **Product Listing**: Fetches products from `/api/products` based on source configuration
- **Category Navigation**: Fetches categories from `/api/categories` based on source configuration

These sections render placeholder HTML with embedded JavaScript that:
1. Reads `window.SITE_CONTEXT` for `siteId` and `tenantId`
2. Constructs API URLs based on section source configuration
3. Fetches and renders data client-side

## Templates

Pre-built site configuration templates (`templates.ts`):

- **`minimalStoreTemplate()`**: Basic e-commerce store with hero, category nav, product listing
- **`brandStoryTemplate()`**: Story-focused site with hero, features, testimonials

Templates can be used as starting points or fallback defaults.

## Security Considerations

1. **Authentication**: All management endpoints require authentication and tenant isolation
2. **Authorization**: Site ownership verified before any operations
3. **Rate Limiting**: AI chat endpoint limited to 10 requests/minute
4. **HTML Sanitization**: CustomHtml sections sanitized to prevent XSS
5. **Input Validation**: All configurations validated with Zod schemas
6. **SQL Injection**: Protected via Drizzle ORM parameterized queries

## Limitations & Future Improvements

1. **SSE Preview**: Currently uses in-memory store (single instance). Should use Durable Objects for multi-instance support.

2. **Responsive Rendering**: Current implementation uses simplified responsive handling. Full responsive support requires CSS media queries in rendered HTML.

3. **HTML Sanitization**: Basic sanitization implemented. Production should use DOMPurify or similar library.

4. **Image URLs**: Image URLs hardcoded to `/api/images/raw/{imageId}`. Should be configurable.

5. **Client-Side Rendering**: Product listings and category navs use client-side JavaScript. Could be server-rendered for better SEO.

6. **Form Handling**: Newsletter signup and contact forms render HTML but don't handle submissions. Need backend endpoints.

7. **Styling**: Minimal CSS generated. Full styling system needed for production-ready sites.

8. **Error Handling**: Some error cases return generic HTML. Should have proper error pages.

## Usage Examples

### Creating a Site Configuration

```typescript
import { updateSiteConfig } from './services/siteConfig';

const config = {
  version: 1,
  theme: 'light',
  header: {
    variant: 'simple',
    navLinks: [
      { id: crypto.randomUUID(), label: 'Home', href: '/' },
      { id: crypto.randomUUID(), label: 'Shop', href: '/shop' }
    ]
  },
  footer: {
    variant: 'simple',
    columns: []
  },
  pages: [
    {
      id: crypto.randomUUID(),
      path: '/',
      title: 'Home',
      sections: [
        {
          id: crypto.randomUUID(),
          kind: 'hero',
          heading: 'Welcome to Our Store'
        }
      ]
    }
  ]
};

await updateSiteConfig(env, siteId, tenantId, config);
```

### Using AI Chat

```bash
curl -X POST https://api.example.com/api/sites/{siteId}/builder/chat \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "Add a testimonials section after the hero section"
  }'
```

### Rendering a Storefront

```bash
# Public endpoint - no authentication required
curl https://api.example.com/sites/{siteId}/
```

## Related Documentation

- `builderSchema.ts`: Complete TypeScript type definitions
- `schema.zod.ts`: Zod validation schemas
- Database schema: `src/db/schema.ts` (see `sites` and `site_settings` tables)
- Authentication: `src/auth/README.md`

