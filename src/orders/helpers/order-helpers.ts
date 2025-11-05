import { eq, and, inArray, sql, like } from 'drizzle-orm';
import { createDb } from '../../lib/database/db';
import { orders, products, inventory, sites } from '../../db/schema';
import type { CreateOrderItem } from '../../lib/validation/schemas';

export interface FetchedProductData {
  productId: string;
  priceCents: number;
  productTitle: string;
  productStatus: string;
  productTenantId: string;
  productSiteId: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  fetchedPrices?: Map<string, number>; // productId -> price
  productData?: Map<string, FetchedProductData>; // productId -> product data
}

/**
 * Generate unique order number for a tenant
 * Format: ORD-{YYYY}-{SEQUENCE}
 */
export async function generateOrderNumber(
  tenantId: string,
  db: ReturnType<typeof createDb>
): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prefix = `ORD-${currentYear}-`;

  // Find the highest order number for this tenant and year
  const existingOrders = await db
    .select({ orderNumber: orders.orderNumber })
    .from(orders)
    .where(
      and(
        eq(orders.tenantId, tenantId),
        like(orders.orderNumber, `${prefix}%`)
      )
    )
    .orderBy(sql`${orders.orderNumber} DESC`)
    .limit(1);

  let sequence = 1;

  if (existingOrders.length > 0 && existingOrders[0]) {
    const lastOrderNumber = existingOrders[0].orderNumber;
    const lastSequence = parseInt(lastOrderNumber.split('-')[2] || '0', 10);
    sequence = lastSequence + 1;
  }

  // Format sequence as 4-digit number (e.g., 0001, 0002, etc.)
  const sequenceStr = sequence.toString().padStart(4, '0');
  return `${prefix}${sequenceStr}`;
}

/**
 * Fetch and validate order items (products only, no variants)
 * Returns fetched prices and product data from database
 */
export async function validateOrderItems(
  items: CreateOrderItem[],
  tenantId: string,
  siteId: string,
  db: ReturnType<typeof createDb>
): Promise<ValidationResult> {
  const errors: string[] = [];
  const fetchedPrices = new Map<string, number>();
  const productData = new Map<string, FetchedProductData>();

  if (items.length === 0) {
    return {
      valid: false,
      errors: ['Items array cannot be empty'],
    };
  }

  // Get all product IDs
  const productIds = items.map((item) => item.productId);

  // Fetch all products in one query
  const fetchedProducts = await db
    .select({
      productId: products.id,
      productTitle: products.title,
      productStatus: products.status,
      productTenantId: products.tenantId,
      productSiteId: products.siteId,
      priceCents: products.priceAmountCents,
      currencyCode: products.currencyCode,
    })
    .from(products)
    .where(
      and(
        inArray(products.id, productIds),
        eq(products.tenantId, tenantId),
        eq(products.siteId, siteId)
      )
    );

  // Check if all products were found
  const foundProductIds = new Set(fetchedProducts.map((p) => p.productId));
  const missingProductIds = productIds.filter((id) => !foundProductIds.has(id));

  if (missingProductIds.length > 0) {
    errors.push(`Products not found: ${missingProductIds.join(', ')}`);
  }

  // Validate each product
  for (const product of fetchedProducts) {
    // Check tenant ownership
    if (product.productTenantId !== tenantId) {
      errors.push(`Product ${product.productId} does not belong to tenant ${tenantId}`);
      continue;
    }

    // Check site ownership
    if (product.productSiteId !== siteId) {
      errors.push(`Product ${product.productId} does not belong to site ${siteId}`);
      continue;
    }

    // Check product is active
    if (product.productStatus !== 'active') {
      errors.push(
        `Product ${product.productId} is not active (status: ${product.productStatus})`
      );
      continue;
    }

    // Check price is set
    if (product.priceCents === null || product.priceCents === undefined) {
      errors.push(`Product ${product.productId} does not have a price set`);
      continue;
    }

    // Store fetched data
    fetchedPrices.set(product.productId, product.priceCents);
    productData.set(product.productId, {
      productId: product.productId,
      priceCents: product.priceCents,
      productTitle: product.productTitle,
      productStatus: product.productStatus,
      productTenantId: product.productTenantId,
      productSiteId: product.productSiteId,
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    fetchedPrices,
    productData,
  };
}

/**
 * Check inventory availability for all items
 */
export async function checkInventory(
  items: CreateOrderItem[],
  tenantId: string,
  siteId: string,
  db: ReturnType<typeof createDb>
): Promise<{ valid: boolean; errors: string[] }> {
  const errors: string[] = [];
  const productIds = items.map((item) => item.productId);

  // Fetch inventory for all products
  const inventoryRecords = await db
    .select({
      productId: inventory.productId,
      quantity: inventory.quantity,
    })
    .from(inventory)
    .where(
      and(
        inArray(inventory.productId, productIds),
        eq(inventory.tenantId, tenantId),
        eq(inventory.siteId, siteId)
      )
    );

  // Create a map of productId -> available quantity
  const inventoryMap = new Map(
    inventoryRecords.map((inv) => [inv.productId, inv.quantity])
  );

  // Check each item
  for (const item of items) {
    const availableQuantity = inventoryMap.get(item.productId) ?? 0;

    if (availableQuantity < item.quantity) {
      errors.push(
        `Insufficient inventory for product ${item.productId}: requested ${item.quantity}, available ${availableQuantity}`
      );
    }
  }

  // Check if any products have no inventory record
  const foundProductIds = new Set(inventoryRecords.map((inv) => inv.productId));
  const missingInventoryProductIds = productIds.filter((id) => !foundProductIds.has(id));

  if (missingInventoryProductIds.length > 0) {
    // If inventory records don't exist, we might want to allow the order
    // or treat it as 0 inventory. For now, we'll treat missing inventory as 0.
    for (const productId of missingInventoryProductIds) {
      const item = items.find((i) => i.productId === productId);
      if (item && item.quantity > 0) {
        errors.push(
          `No inventory record found for product ${productId}: requested ${item.quantity}, available 0`
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Calculate order totals from items and pricing info
 */
export function calculateOrderTotals(
  items: Array<{ quantity: number; unitPriceCents: number }>,
  taxCents: number = 0,
  shippingCents: number = 0,
  discountCents: number = 0
): {
  subtotalCents: number;
  taxCents: number;
  shippingCents: number;
  discountCents: number;
  totalCents: number;
} {
  const subtotalCents = items.reduce(
    (sum, item) => sum + item.quantity * item.unitPriceCents,
    0
  );

  const totalCents = subtotalCents + taxCents + shippingCents - discountCents;

  return {
    subtotalCents,
    taxCents,
    shippingCents,
    discountCents,
    totalCents,
  };
}

/**
 * Get tenant ID from site ID
 */
export async function getTenantIdFromSite(
  siteId: string,
  db: ReturnType<typeof createDb>
): Promise<string | null> {
  const site = await db
    .select({ tenantId: sites.tenantId })
    .from(sites)
    .where(eq(sites.id, siteId))
    .limit(1);

  return site.length > 0 && site[0] ? site[0].tenantId : null;
}
