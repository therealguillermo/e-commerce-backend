import { eq, and, inArray } from 'drizzle-orm';
import { createDb } from '../../lib/database/db';
import { inventory, orderItems } from '../../db/schema';

/**
 * Decrease inventory quantities for order items
 * Called when payment succeeds
 */
export async function decreaseInventory(
  orderId: string,
  tenantId: string,
  siteId: string,
  db: ReturnType<typeof createDb>
): Promise<{ success: boolean; errors: string[] }> {
  const errors: string[] = [];

  // Get all order items for this order
  const items = await db
    .select({
      productId: orderItems.productId,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));

  const productIds = items.map((item) => item.productId);

  if (productIds.length === 0) {
    return { success: false, errors: ['No order items found'] };
  }

  // Fetch current inventory
  const inventoryRecords = await db
    .select({
      id: inventory.id,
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

  // Update inventory for each item
  for (const item of items) {
    const inventoryRecord = inventoryRecords.find((inv) => inv.productId === item.productId);

    if (!inventoryRecord) {
      // If no inventory record exists, we might want to create one or skip
      // For now, we'll log an error but continue
      errors.push(`No inventory record found for product ${item.productId}`);
      continue;
    }

    const newQuantity = inventoryRecord.quantity - item.quantity;

    if (newQuantity < 0) {
      errors.push(
        `Cannot decrease inventory for product ${item.productId}: would result in negative quantity`
      );
      continue;
    }

    // Update inventory
    await db
      .update(inventory)
      .set({ quantity: newQuantity })
      .where(eq(inventory.id, inventoryRecord.id));
  }

  return {
    success: errors.length === 0,
    errors,
  };
}

/**
 * Restore inventory quantities for order items
 * Called when order is cancelled or refunded
 */
export async function restoreInventory(
  orderId: string,
  tenantId: string,
  siteId: string,
  db: ReturnType<typeof createDb>
): Promise<{ success: boolean; errors: string[] }> {
  const errors: string[] = [];

  // Get all order items for this order
  const items = await db
    .select({
      productId: orderItems.productId,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));

  const productIds = items.map((item) => item.productId);

  if (productIds.length === 0) {
    return { success: false, errors: ['No order items found'] };
  }

  // Fetch current inventory
  const inventoryRecords = await db
    .select({
      id: inventory.id,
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

  // Update inventory for each item
  for (const item of items) {
    const inventoryRecord = inventoryRecords.find((inv) => inv.productId === item.productId);

    if (!inventoryRecord) {
      // If no inventory record exists, create one
      const newInventoryId = crypto.randomUUID();
      await db.insert(inventory).values({
        id: newInventoryId,
        tenantId,
        siteId,
        productId: item.productId,
        quantity: item.quantity,
        safetyStock: 0,
      });
      continue;
    }

    // Restore inventory
    const newQuantity = inventoryRecord.quantity + item.quantity;

    await db
      .update(inventory)
      .set({ quantity: newQuantity })
      .where(eq(inventory.id, inventoryRecord.id));
  }

  return {
    success: errors.length === 0,
    errors,
  };
}
