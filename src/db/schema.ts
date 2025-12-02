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
    logoUrl: text("logo_url"), // deprecated - use logoImageId instead
    logoImageId: text("logo_image_id").references(() => images.id, { onDelete: "set null" }),
    theme: text("theme"),
    config: text("config", { mode: "json" }).$type<Record<string, unknown>>().default({}).notNull(),
  },
  (t) => ({
    siteSettingsSiteUnique: uniqueIndex("site_settings_site_unique").on(t.siteId),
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
    categoryId: text("category_id").notNull().references(() => categories.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    status: text("status").notNull(), // draft|active|archived
    mainImageId: text("main_image_id").references(() => images.id, { onDelete: "set null" }),
    // Price fields - stored directly on product
    priceAmountCents: integer("price_amount_cents").notNull(), // Price in cents
    currencyCode: text("currency_code").default("USD").notNull(), // Currency code (ISO 4217)
    sku: text("sku").notNull(), // SKU for the product
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
    updatedAt: integer("updated_at").default(sql`(unixepoch())`).notNull(),
    deletedAt: integer("deleted_at"),
  },
  (t) => ({
    productsTenantSiteSlugUnique: uniqueIndex(
      "products_tenant_site_slug_unique"
    ).on(t.tenantId, t.siteId, t.slug),
    productsTenantSiteSkuUnique: uniqueIndex(
      "products_tenant_site_sku_unique"
    ).on(t.tenantId, t.siteId, t.sku),
    productsStatusCheck: check(
      "products_status_check",
      sql`("status" IN ('draft','active','archived'))`
    ),
    productsPriceNonnegative: check(
      "products_price_nonnegative",
      sql`"price_amount_cents" >= 0`
    ),
    productsCurrencyCodeCheck: check(
      "products_currency_code_check",
      sql`("currency_code" = 'USD' OR length("currency_code") = 3)`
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
  imageId: text("image_id").notNull().references(() => images.id, { onDelete: "cascade" }),
  alt: text("alt"),
  position: integer("position").default(0).notNull(),
});

export const showcases = sqliteTable(
  "showcases",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    siteId: text("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
    imageIds: text("image_ids", { mode: "json" }).$type<string[]>().default([]).notNull(), // Array of image UUIDs
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
    updatedAt: integer("updated_at").default(sql`(unixepoch())`).notNull(),
  },
  (t) => ({
    showcasesSiteUnique: uniqueIndex("showcases_site_unique").on(t.siteId), // One showcase per site
  })
);

// Layer D — Media
export const images = sqliteTable(
  "images",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    siteId: text("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
    r2Key: text("r2_key").notNull(), // key in R2 bucket
    name: text("name").notNull(), // original filename
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
  },
  (t) => ({
    imagesTenantSiteKeyUnique: uniqueIndex("images_tenant_site_key_unique").on(
      t.tenantId,
      t.siteId,
      t.r2Key
    ),
  })
);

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
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull(),
    safetyStock: integer("safety_stock").default(0).notNull(),
  },
  (t) => ({
    inventoryTenantSiteProductUnique: uniqueIndex(
      "inventory_tenant_site_product_unique"
    ).on(t.tenantId, t.siteId, t.productId),
    inventoryQuantityNonnegative: check(
      "inventory_quantity_nonnegative",
      sql`"quantity" >= -1`
    ),
    inventorySafetyNonnegative: check(
      "inventory_safety_nonnegative",
      sql`"safety_stock" >= 0`
    ),
  })
);

// Layer E — Orders & Payments
export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    siteId: text("site_id").notNull().references(() => sites.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }), // nullable for guest orders
    orderNumber: text("order_number").notNull(), // Human-readable: "ORD-2024-0001"
    status: text("status").notNull(), // 'pending'|'processing'|'shipped'|'delivered'|'cancelled'|'refunded'
    currencyCode: text("currency_code").default("USD").notNull(),
    subtotalCents: integer("subtotal_cents").notNull(), // Sum of all items
    taxCents: integer("tax_cents").default(0).notNull(), // Tax amount
    shippingCents: integer("shipping_cents").default(0).notNull(), // Shipping cost
    discountCents: integer("discount_cents").default(0).notNull(), // Discount amount
    totalCents: integer("total_cents").notNull(), // Final total
    customerEmail: text("customer_email").notNull(), // Customer email
    customerName: text("customer_name").notNull(), // Customer full name
    shippingAddress: text("shipping_address", { mode: "json" }).$type<Record<string, unknown>>().notNull(), // JSON: address object
    billingAddress: text("billing_address", { mode: "json" }).$type<Record<string, unknown>>().notNull(), // JSON: address object
    notes: text("notes"), // Optional order notes
    stripePaymentIntentId: text("stripe_payment_intent_id"), // Stripe PaymentIntent ID
    paymentStatus: text("payment_status"), // 'pending'|'succeeded'|'failed'|'refunded'
    stripeFeeCents: integer("stripe_fee_cents"), // Stripe processing fee (2.9% + $0.30) - tracked for accounting
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
    updatedAt: integer("updated_at").default(sql`(unixepoch())`).notNull(),
    cancelledAt: integer("cancelled_at"), // When order was cancelled
  },
  (t) => ({
    ordersStatusCheck: check(
      "orders_status_check",
      sql`("status" IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'))`
    ),
    ordersPaymentStatusCheck: check(
      "orders_payment_status_check",
      sql`("payment_status" IS NULL OR "payment_status" IN ('unpaid', 'pending', 'succeeded', 'failed', 'refunded'))`
    ),
    ordersCurrencyCodeCheck: check(
      "orders_currency_code_check",
      sql`("currency_code" = 'USD' OR length("currency_code") = 3)`
    ),
    ordersSubtotalNonnegative: check(
      "orders_subtotal_nonnegative",
      sql`"subtotal_cents" >= 0`
    ),
    ordersTaxNonnegative: check(
      "orders_tax_nonnegative",
      sql`"tax_cents" >= 0`
    ),
    ordersShippingNonnegative: check(
      "orders_shipping_nonnegative",
      sql`"shipping_cents" >= 0`
    ),
    ordersDiscountNonnegative: check(
      "orders_discount_nonnegative",
      sql`"discount_cents" >= 0`
    ),
    ordersStripeFeeNonnegative: check(
      "orders_stripe_fee_nonnegative",
      sql`("stripe_fee_cents" IS NULL OR "stripe_fee_cents" >= 0)`
    ),
    ordersTotalNonnegative: check(
      "orders_total_nonnegative",
      sql`"total_cents" >= 0`
    ),
    ordersTotalCalculation: check(
      "orders_total_calculation",
      sql`"total_cents" = "subtotal_cents" + "tax_cents" + "shipping_cents" - "discount_cents"`
    ),
    // Order numbers are unique per tenant
    ordersTenantOrderNumberUnique: uniqueIndex("orders_tenant_order_number_unique").on(t.tenantId, t.orderNumber),
  })
);

export const orderItems = sqliteTable(
  "order_items",
  {
    id: text("id").primaryKey(), // uuid
    orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(), // Quantity ordered
    unitPriceCents: integer("unit_price_cents").notNull(), // Price per unit (locked at order time)
    totalPriceCents: integer("total_price_cents").notNull(), // Total for this line item
    productTitle: text("product_title").notNull(), // Snapshot of product title
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
  },
  (t) => ({
    orderItemsQuantityCheck: check(
      "order_items_quantity_check",
      sql`"quantity" > 0`
    ),
    orderItemsUnitPriceNonnegative: check(
      "order_items_unit_price_nonnegative",
      sql`"unit_price_cents" >= 0`
    ),
    orderItemsTotalPriceNonnegative: check(
      "order_items_total_price_nonnegative",
      sql`"total_price_cents" >= 0`
    ),
    orderItemsTotalCalculation: check(
      "order_items_total_calculation",
      sql`"total_price_cents" = "quantity" * "unit_price_cents"`
    ),
  })
);

// Webhook idempotency tracking
export const processedWebhookEvents = sqliteTable("processed_webhook_events", {
  eventId: text("event_id").primaryKey(), // Stripe event ID (e.g., "evt_1234567890")
  processedAt: integer("processed_at").default(sql`(unixepoch())`).notNull(), // When the event was processed
});

export type StripeBalanceEntry = {
  amount: number;
  currency: string;
};

export type StripePayoutSnapshot = {
  id: string;
  amount: number;
  currency: string;
  status: string;
  arrivalDate: number;
  created: number;
  method: 'standard' | 'instant';
  description?: string | null;
  statementDescriptor?: string | null;
};

export type StripeTransactionSnapshot = {
  id: string;
  amount: number;
  currency: string;
  type: string;
  created: number;
  description?: string | null;
  fee?: number | null;
  net?: number | null;
};

export type FinanceSnapshot = {
  fetchedAt: number;
  balances: {
    pending: StripeBalanceEntry[];
    available: StripeBalanceEntry[];
    instantAvailable: StripeBalanceEntry[];
  };
  payouts: StripePayoutSnapshot[];
  transactions: StripeTransactionSnapshot[];
};

export const tenantStripeAccounts = sqliteTable(
  "tenant_stripe_accounts",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    stripeAccountId: text("stripe_account_id").notNull(),
    status: text("status").notNull(),
    capabilities: text("capabilities", { mode: "json" })
      .$type<Record<string, string>>()
      .default({})
      .notNull(),
    requirementsCurrentlyDue: text("requirements_currently_due", {
      mode: "json",
    })
      .$type<string[]>()
      .default([])
      .notNull(),
    requirementsDueBy: integer("requirements_due_by"),
    requirementsDisabledReason: text("requirements_disabled_reason"),
    lastOnboardingUrl: text("last_onboarding_url"),
    lastOnboardingCreatedAt: integer("last_onboarding_created_at"),
    financeSnapshot: text("finance_snapshot", { mode: "json" })
      .$type<FinanceSnapshot | null>()
      .default(null),
    snapshotUpdatedAt: integer("snapshot_updated_at"),
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
    updatedAt: integer("updated_at").default(sql`(unixepoch())`).notNull(),
  },
  (t) => ({
    stripeAccountUnique: uniqueIndex(
      "tenant_stripe_accounts_stripe_account_unique"
    ).on(t.stripeAccountId),
    tenantUnique: uniqueIndex("tenant_stripe_accounts_tenant_unique").on(
      t.tenantId
    ),
  })
);

export type TenantStripeAccount = typeof tenantStripeAccounts.$inferSelect;
export type NewTenantStripeAccount = typeof tenantStripeAccounts.$inferInsert;

export const tenantTaxSettings = sqliteTable(
  "tenant_tax_settings",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    enabledStates: text("enabled_states", { mode: "json" })
      .$type<string[]>()
      .default([])
      .notNull(), // JSON array of state codes: ["CA", "NY", "TX"]
    taxCalculationMethod: text("tax_calculation_method")
      .notNull()
      .default("manual"), // 'manual' | 'stripe_tax'
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
    updatedAt: integer("updated_at").default(sql`(unixepoch())`).notNull(),
  },
  (t) => ({
    tenantTaxSettingsTenantUnique: uniqueIndex(
      "tenant_tax_settings_tenant_unique"
    ).on(t.tenantId),
    taxMethodCheck: check(
      "tenant_tax_settings_method_check",
      sql`("tax_calculation_method" IN ('manual', 'stripe_tax'))`
    ),
  })
);

export type TenantTaxSettings = typeof tenantTaxSettings.$inferSelect;
export type NewTenantTaxSettings = typeof tenantTaxSettings.$inferInsert;

export const tenantPaymentSettings = sqliteTable(
  "tenant_payment_settings",
  {
    id: text("id").primaryKey(), // uuid
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    stripeFeeHandling: text("stripe_fee_handling")
      .notNull()
      .default("tenant_absorbs"), // 'tenant_absorbs' | 'customer_pays'
    createdAt: integer("created_at").default(sql`(unixepoch())`).notNull(),
    updatedAt: integer("updated_at").default(sql`(unixepoch())`).notNull(),
  },
  (t) => ({
    tenantPaymentSettingsTenantUnique: uniqueIndex(
      "tenant_payment_settings_tenant_unique"
    ).on(t.tenantId),
    feeHandlingCheck: check(
      "tenant_payment_settings_fee_handling_check",
      sql`("stripe_fee_handling" IN ('tenant_absorbs', 'customer_pays'))`
    ),
  })
);

export type TenantPaymentSettings = typeof tenantPaymentSettings.$inferSelect;
export type NewTenantPaymentSettings = typeof tenantPaymentSettings.$inferInsert;
