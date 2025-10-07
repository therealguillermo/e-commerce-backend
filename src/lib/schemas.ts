import { z } from 'zod';

// Product schemas
export const ProductSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  title: z.string().min(1, 'Title is required').max(255, 'Title too long'),
  priceCents: z.number().int().min(0, 'Price must be positive'),
  imageKey: z.string().optional(),
  published: z.boolean().default(true),
});

export const CreateProductSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID format'),
  title: z.string().min(1, 'Title is required').max(255, 'Title too long'),
  priceCents: z.number().int().min(0, 'Price must be positive'),
  imageKey: z.string().optional(),
  published: z.boolean().default(true),
});

export const UpdateProductSchema = z.object({
  title: z.string().min(1, 'Title is required').max(255, 'Title too long').optional(),
  priceCents: z.number().int().min(0, 'Price must be positive').optional(),
  imageKey: z.string().optional(),
  published: z.boolean().optional(),
});

// Tenant schemas
export const TenantSchema = z.object({
  id: z.string().uuid(),
  subdomain: z.string().min(1, 'Subdomain is required').max(63, 'Subdomain too long'),
  name: z.string().min(1, 'Name is required').max(255, 'Name too long'),
  plan: z.enum(['free', 'pro', 'enterprise']).default('free'),
  createdAt: z.number().int().positive(),
});

export const CreateTenantSchema = z.object({
  subdomain: z.string().min(1, 'Subdomain is required').max(63, 'Subdomain too long'),
  name: z.string().min(1, 'Name is required').max(255, 'Name too long'),
  plan: z.enum(['free', 'pro', 'enterprise']).default('free'),
});

// Query parameter schemas
export const GetProductsQuerySchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID format'),
  limit: z.string().regex(/^\d+$/).transform(Number).optional(),
  offset: z.string().regex(/^\d+$/).transform(Number).optional(),
});

// Response schemas
export const ProductResponseSchema = z.object({
  product: ProductSchema,
});

export const ProductsResponseSchema = z.object({
  products: z.array(ProductSchema),
  total: z.number().int().min(0).optional(),
});

export const ErrorResponseSchema = z.object({
  error: z.string(),
  details: z.string().optional(),
});

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.string().datetime(),
});

// Type exports
export type Product = z.infer<typeof ProductSchema>;
export type CreateProduct = z.infer<typeof CreateProductSchema>;
export type UpdateProduct = z.infer<typeof UpdateProductSchema>;
export type Tenant = z.infer<typeof TenantSchema>;
export type CreateTenant = z.infer<typeof CreateTenantSchema>;
export type GetProductsQuery = z.infer<typeof GetProductsQuerySchema>;
export type ProductResponse = z.infer<typeof ProductResponseSchema>;
export type ProductsResponse = z.infer<typeof ProductsResponseSchema>;
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
