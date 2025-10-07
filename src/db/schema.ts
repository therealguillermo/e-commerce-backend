import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const tenants = sqliteTable("tenants", {
  id: text("id").primaryKey(),
  subdomain: text("subdomain").unique().notNull(),
  name: text("name"),
  plan: text("plan").default("free"),
  createdAt: integer("created_at").default(Math.floor(Date.now()/1000)),
});

export const products = sqliteTable("products", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  title: text("title").notNull(),
  priceCents: integer("price_cents").notNull(),
  imageKey: text("image_key"),
  published: integer("published", { mode: "boolean" }).default(true),
});
