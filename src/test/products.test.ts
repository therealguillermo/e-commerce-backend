import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { products } from '../routes/products';
import { createDb } from '../lib/db';
import { products as productsTable } from '../db/schema';

describe('Products API', () => {
  let app: Hono;
  let db: ReturnType<typeof createDb>;
  const testTenantId = 'test-tenant-123';
  const testProductId = 'test-product-456';

  beforeEach(async (ctx) => {
    app = new Hono();
    app.route('/api/products', products);
    
    // Mock environment
    const env = {
      DB: ctx.env.DB,
    };
    
    db = createDb(env);
    
    // Clean up test data
    await db.delete(productsTable);
  });

  describe('GET /api/products', () => {
    it('should return products for a valid tenant', async () => {
      // Insert test product
      await db.insert(productsTable).values({
        id: testProductId,
        tenantId: testTenantId,
        title: 'Test Product',
        priceCents: 1999,
        imageKey: 'test-image',
        published: true,
      });

      const res = await app.request(`/api/products?tenantId=${testTenantId}`);
      
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.products).toHaveLength(1);
      expect(data.products[0].title).toBe('Test Product');
    });

    it('should return 400 for missing tenantId', async () => {
      const res = await app.request('/api/products');
      expect(res.status).toBe(400);
    });

    it('should return 400 for invalid tenantId format', async () => {
      const res = await app.request('/api/products?tenantId=invalid-uuid');
      expect(res.status).toBe(400);
    });

    it('should support pagination', async () => {
      // Insert multiple products
      for (let i = 0; i < 5; i++) {
        await db.insert(productsTable).values({
          id: `test-product-${i}`,
          tenantId: testTenantId,
          title: `Test Product ${i}`,
          priceCents: 1999 + i,
          published: true,
        });
      }

      const res = await app.request(`/api/products?tenantId=${testTenantId}&limit=2&offset=1`);
      
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.products).toHaveLength(2);
    });
  });

  describe('GET /api/products/:id', () => {
    it('should return a single product', async () => {
      await db.insert(productsTable).values({
        id: testProductId,
        tenantId: testTenantId,
        title: 'Test Product',
        priceCents: 1999,
        published: true,
      });

      const res = await app.request(`/api/products/${testProductId}`);
      
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.product.id).toBe(testProductId);
      expect(data.product.title).toBe('Test Product');
    });

    it('should return 404 for non-existent product', async () => {
      const res = await app.request('/api/products/non-existent-id');
      expect(res.status).toBe(404);
    });

    it('should return 400 for invalid UUID format', async () => {
      const res = await app.request('/api/products/invalid-uuid');
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/products', () => {
    it('should create a new product', async () => {
      const productData = {
        tenantId: testTenantId,
        title: 'New Product',
        priceCents: 2999,
        imageKey: 'new-image',
        published: true,
      };

      const res = await app.request('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(productData),
      });

      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.product.title).toBe('New Product');
      expect(data.product.priceCents).toBe(2999);
      expect(data.product.id).toBeDefined();
    });

    it('should return 400 for invalid data', async () => {
      const invalidData = {
        tenantId: 'invalid-uuid',
        title: '', // Empty title
        priceCents: -100, // Negative price
      };

      const res = await app.request('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invalidData),
      });

      expect(res.status).toBe(400);
    });

    it('should return 400 for missing required fields', async () => {
      const incompleteData = {
        tenantId: testTenantId,
        // Missing title and priceCents
      };

      const res = await app.request('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(incompleteData),
      });

      expect(res.status).toBe(400);
    });
  });

  describe('PUT /api/products/:id', () => {
    beforeEach(async () => {
      await db.insert(productsTable).values({
        id: testProductId,
        tenantId: testTenantId,
        title: 'Original Product',
        priceCents: 1999,
        published: true,
      });
    });

    it('should update a product', async () => {
      const updateData = {
        title: 'Updated Product',
        priceCents: 2999,
      };

      const res = await app.request(`/api/products/${testProductId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData),
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.product.title).toBe('Updated Product');
      expect(data.product.priceCents).toBe(2999);
    });

    it('should return 404 for non-existent product', async () => {
      const updateData = { title: 'Updated Product' };

      const res = await app.request('/api/products/non-existent-id', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData),
      });

      expect(res.status).toBe(404);
    });

    it('should return 400 for invalid update data', async () => {
      const invalidData = {
        title: '', // Empty title
        priceCents: -100, // Negative price
      };

      const res = await app.request(`/api/products/${testProductId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invalidData),
      });

      expect(res.status).toBe(400);
    });
  });

  describe('DELETE /api/products/:id', () => {
    beforeEach(async () => {
      await db.insert(productsTable).values({
        id: testProductId,
        tenantId: testTenantId,
        title: 'Product to Delete',
        priceCents: 1999,
        published: true,
      });
    });

    it('should delete a product', async () => {
      const res = await app.request(`/api/products/${testProductId}`, {
        method: 'DELETE',
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.message).toBe('Product deleted successfully');

      // Verify product is deleted
      const getRes = await app.request(`/api/products/${testProductId}`);
      expect(getRes.status).toBe(404);
    });

    it('should return 404 for non-existent product', async () => {
      const res = await app.request('/api/products/non-existent-id', {
        method: 'DELETE',
      });

      expect(res.status).toBe(404);
    });
  });
});
