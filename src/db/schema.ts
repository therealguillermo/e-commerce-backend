import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  uniqueIndex,
  check,
  foreignKey,
} from "drizzle-orm/sqlite-core";

// Layer A — Platform
export const tenants = sqliteTable("tenants", {
  id: text("id").primaryKey(), // uuid (as text)
  name: text("name").notNull(),
  createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
});

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    email: text("email").notNull(), // store lowercase email; unique scoped to tenant
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull(), // owner|admin|staff (see CHECK below)
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
  },
  (t) => ({
    usersTenantEmailUnique: uniqueIndex("users_tenant_email_unique").on(t.tenantId, t.email),
    usersRoleCheck: check("users_role_check", sql`("role" IN ('owner','admin','staff'))`),
  })
);

export const plans = sqliteTable("plans", {
  id: text("id").primaryKey(), // e.g., free, pro, business
  name: text("name").notNull(),
  maxSites: integer("max_sites").notNull(),
  priceMonthlyCents: integer("price_monthly_cents").notNull(),
  // JSON stored as text with JSON semantics
  features: text("features", { mode: "json" }).$type<Record<string, unknown>>().default({}).notNull(),
});

export const subscriptions = sqliteTable(
  "subscriptions",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    planId: text("plan_id").notNull().references(() => plans.id),
    status: text("status").notNull(), // trial|active|past_due|canceled
    currentPeriodEnd: integer("current_period_end"), // unix seconds, nullable
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
  },
  (t) => ({
    subscriptionsStatusCheck: check(
      "subscriptions_status_check",
      sql`("status" IN ('trial','active','past_due','canceled'))`
    ),
  })
);

// Layer B — Sites
export const sites = sqliteTable(
  "sites",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(), // unique per tenant
    title: text("title"),
    url: text("url"),
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
  },
  (t) => ({
    sitesTenantSlugUnique: uniqueIndex("sites_tenant_slug_unique").on(
      t.tenantId,
      t.slug
    ),
  })
);

export const siteSettings = sqliteTable(
  "site_settings",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    siteId: text("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
    siteTitle: text("site_title"),
    logoUrl: text("logo_url"),
    theme: text("theme"),
    config: text("config", { mode: "json" }).$type<Record<string, unknown>>().default({}).notNull(),
  },
  (t) => ({
    siteSettingsSiteUnique: uniqueIndex("site_settings_site_unique").on(t.siteId),
  })
);

export const domains = sqliteTable(
  "domains",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    siteId: text("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
    hostname: text("hostname").notNull(),
    isPrimary: integer("is_primary", { mode: "boolean" }).default(false).notNull(),
  },
  (t) => ({
    domainsSiteHostnameUnique: uniqueIndex("domains_site_hostname_unique").on(
      t.siteId,
      t.hostname
    ),
  })
);

// Layer C — Catalog
export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    siteId: text("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    parentId: text("parent_id"), // self-referential optional
  },
  (t) => ({
    categoriesTenantSiteSlugUnique: uniqueIndex(
      "categories_tenant_site_slug_unique"
    ).on(t.tenantId, t.siteId, t.slug),
    categoriesParentFk: foreignKey({
      columns: [t.parentId],
      foreignColumns: [t.id],
      name: "categories_parent_fk",
    }),
  })
);

export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    siteId: text("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    status: text("status").notNull(), // draft|active|archived
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
    updatedAt: integer("updated_at").default(sql`(unixepoch())`).notNull(),
    deletedAt: integer("deleted_at"),
  },
  (t) => ({
    productsTenantSiteSlugUnique: uniqueIndex(
      "products_tenant_site_slug_unique"
    ).on(t.tenantId, t.siteId, t.slug),
    productsStatusCheck: check(
      "products_status_check",
      sql`("status" IN ('draft','active','archived'))`
    ),
  })
);

export const productCategories = sqliteTable(
  "product_categories",
  {
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    categoryId: text("category_id").notNull().references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => ({
    productCategoriesPk: primaryKey({
      name: "product_categories_pk",
      columns: [t.productId, t.categoryId],
    }),
  })
);

export const productImages = sqliteTable("product_images", {
  id: text("id").primaryKey(), // uuid
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  siteId: text("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
  productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  alt: text("alt"),
  position: integer("position").default(0).notNull(),
});

export const productVariants = sqliteTable(
  "product_variants",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    siteId: text("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull(),
    // Monetary amount stored as integer cents for precision
    priceAmountCents: integer("price_amount_cents").notNull(),
    currencyCode: text("currency_code").default("USD").notNull(),
    attributes: text("attributes", { mode: "json" }).$type<Record<string, unknown>>().default({}).notNull(),
  },
  (t) => ({
    productVariantsTenantSiteSkuUnique: uniqueIndex(
      "product_variants_tenant_site_sku_unique"
    ).on(t.tenantId, t.siteId, t.sku),
    // Enforce non-negative integer cents for price
    productVariantsPriceNonnegative: check(
      "product_variants_price_nonnegative",
      sql`"price_amount_cents" >= 0`
    ),
    // currency_code should be 3 chars (CHAR(3) equivalent)
    productVariantsCurrencyLen: check(
      "product_variants_currency_len",
      sql`length("currency_code") = 3`
    ),
  })
);

export const inventory = sqliteTable(
  "inventory",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    siteId: text("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
    variantId: text("variant_id").notNull().references(() => productVariants.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull(),
    safetyStock: integer("safety_stock").default(0).notNull(),
  },
  (t) => ({
    inventoryTenantSiteVariantUnique: uniqueIndex(
      "inventory_tenant_site_variant_unique"
    ).on(t.tenantId, t.siteId, t.variantId),
    inventoryQuantityNonnegative: check(
      "inventory_quantity_nonnegative",
      sql`"quantity" >= 0`
    ),
    inventorySafetyNonnegative: check(
      "inventory_safety_nonnegative",
      sql`"safety_stock" >= 0`
    ),
  })
);
