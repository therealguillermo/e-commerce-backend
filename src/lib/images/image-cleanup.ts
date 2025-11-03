import { createDb } from '../database/db';
import { images, products, siteSettings, productImages } from '../../db/schema';
import { eq, and, or } from 'drizzle-orm';

/**
 * Check if an image is still referenced anywhere in the system
 * @param db Database instance
 * @param imageId Image ID to check
 * @returns true if image is referenced, false if it's dangling
 */
export async function isImageReferenced(
  db: ReturnType<typeof createDb>,
  imageId: string
): Promise<boolean> {
  // Check all possible references in parallel
  const [
    productMainImage,
    siteLogo,
    productImageEntries,
  ] = await Promise.all([
    // Check if image is used as a product's main image
    db
      .select()
      .from(products)
      .where(eq(products.mainImageId, imageId))
      .limit(1),
    
    // Check if image is used as a site logo
    db
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.logoImageId, imageId))
      .limit(1),
    
    // Check if image is used in product_images table
    db
      .select()
      .from(productImages)
      .where(eq(productImages.imageId, imageId))
      .limit(1),
  ]);

  // Image is referenced if any of these checks found a match
  return (
    productMainImage.length > 0 ||
    siteLogo.length > 0 ||
    productImageEntries.length > 0
  );
}

/**
 * Delete an image if it's no longer referenced anywhere
 * This safely handles the case where multiple products might share the same image
 * @param db Database instance
 * @param env Cloudflare environment (for R2 access)
 * @param imageId Image ID to potentially delete
 * @returns true if image was deleted, false if it's still referenced
 */
export async function cleanupImageIfUnused(
  db: ReturnType<typeof createDb>,
  env: any,
  imageId: string
): Promise<boolean> {
  // First, check if image exists
  const imageRecord = await db
    .select()
    .from(images)
    .where(eq(images.id, imageId))
    .limit(1);

  if (imageRecord.length === 0) {
    // Image doesn't exist, nothing to clean up
    return false;
  }

  const image = imageRecord[0]!;

  // Check if image is still referenced
  const isReferenced = await isImageReferenced(db, imageId);

  if (isReferenced) {
    // Image is still in use, don't delete
    console.log(`[Image Cleanup] Image ${imageId} is still referenced, skipping deletion`);
    return false;
  }

  // Image is not referenced anywhere, safe to delete
  console.log(`[Image Cleanup] Image ${imageId} is not referenced, proceeding with deletion`);
  try {
    // Delete from R2 storage
    const r2Bucket = env.ASSETS;
    if (r2Bucket) {
      console.log(`[Image Cleanup] Deleting image ${imageId} from R2: ${image.r2Key}`);
      await r2Bucket.delete(image.r2Key);
      console.log(`[Image Cleanup] Successfully deleted image ${imageId} from R2`);
    } else {
      console.warn(`[Image Cleanup] R2 bucket not available, skipping R2 deletion for image ${imageId}`);
    }

    // Delete from database
    console.log(`[Image Cleanup] Deleting image ${imageId} from database`);
    await db.delete(images).where(eq(images.id, imageId));
    console.log(`[Image Cleanup] Successfully deleted image ${imageId} from database`);

    return true;
  } catch (error) {
    console.error(`[Image Cleanup] Error deleting image ${imageId}:`, error);
    // Don't throw - we don't want to fail the main operation if cleanup fails
    // Log the error for monitoring
    return false;
  }
}

/**
 * Clean up images for a product when it's deleted
 * Checks both mainImageId and all product_images entries
 * @param db Database instance
 * @param env Cloudflare environment
 * @param productId Product ID that was deleted
 */
export async function cleanupProductImages(
  db: ReturnType<typeof createDb>,
  env: any,
  productId: string
): Promise<void> {
  try {
    // Get the product's main image ID before it's deleted
    // (Note: This should be called BEFORE deleting the product)
    const product = await db
      .select({ mainImageId: products.mainImageId })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    const mainImageId = product.length > 0 ? product[0]?.mainImageId : null;

    // Get all product_images entries for this product
    const productImageEntries = await db
      .select({ imageId: productImages.imageId })
      .from(productImages)
      .where(eq(productImages.productId, productId));

    // Collect all unique image IDs to check
    const imageIdsToCheck = new Set<string>();
    if (mainImageId) {
      imageIdsToCheck.add(mainImageId);
    }
    productImageEntries.forEach((entry) => {
      if (entry.imageId) {
        imageIdsToCheck.add(entry.imageId);
      }
    });

    // Clean up each image (will only delete if not referenced elsewhere)
    await Promise.all(
      Array.from(imageIdsToCheck).map((imageId) =>
        cleanupImageIfUnused(db, env, imageId)
      )
    );
  } catch (error) {
    console.error(`Error cleaning up product images for product ${productId}:`, error);
    // Don't throw - cleanup failure shouldn't break product deletion
  }
}

