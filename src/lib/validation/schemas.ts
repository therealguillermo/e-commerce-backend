import { z } from 'zod';

// Product schemas
export const ProductSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  siteId: z.string().uuid(),
  categoryId: z.string().uuid(),
  slug: z.string().min(1, 'Slug is required').max(255, 'Slug too long'),
  title: z.string().min(1, 'Title is required').max(255, 'Title too long'),
  description: z.string().optional(),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  mainImageId: z.string().uuid().nullable().optional(),
  createdAt: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
  deletedAt: z.number().int().positive().optional(),
});

export const CreateProductSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID format').optional(), // Optional since we set it from authenticated user
  siteId: z.string().uuid('Invalid site ID format'),
  categoryId: z.string().uuid('Invalid category ID format').optional(), // Optional - defaults to Main category
  slug: z.string().min(1, 'Slug is required').max(255, 'Slug too long'),
  title: z.string().min(1, 'Title is required').max(255, 'Title too long'),
  description: z.string().optional(),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  mainImageId: z.string().uuid('Invalid image ID format').nullable().optional(),
});

export const UpdateProductSchema = z.object({
  categoryId: z.string().uuid('Invalid category ID format').optional(),
  slug: z.string().min(1, 'Slug is required').max(255, 'Slug too long').optional(),
  title: z.string().min(1, 'Title is required').max(255, 'Title too long').optional(),
  description: z.string().optional(),
  status: z.enum(['draft', 'active', 'archived']).optional(),
  mainImageId: z.string().uuid('Invalid image ID format').nullable().optional(),
});

// Tenant schemas
export const TenantSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1, 'Name is required').max(255, 'Name too long'),
  createdAt: z.number().int().positive(),
});

export const CreateTenantSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255, 'Name too long'),
});

// User schemas
export const UserSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  email: z.string().email('Invalid email format'),
  role: z.enum(['owner', 'admin', 'staff']),
  createdAt: z.number().int().positive(),
});

export const CreateUserSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID format'),
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters')
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, 
           'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
  role: z.enum(['owner', 'admin', 'staff']).default('staff'),
});

// Authentication schemas
export const LoginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

export const RegisterSchema = z.object({
  tenantName: z.string().min(1, 'Tenant name is required').max(255, 'Tenant name too long'),
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters')
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, 
           'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'),
});

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const AuthResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: UserSchema,
  tenant: TenantSchema,
});

export const JWTPayloadSchema = z.object({
  userId: z.string().uuid(),
  tenantId: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(['owner', 'admin', 'staff']),
  iat: z.number(),
  exp: z.number(),
});

// Category schemas
export const CategorySchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  siteId: z.string().uuid(),
  slug: z.string().min(1, 'Slug is required').max(255, 'Slug too long'),
  name: z.string().min(1, 'Name is required').max(255, 'Name too long'),
  parentId: z.string().uuid().optional(),
});

export const CreateCategorySchema = z.object({
  siteId: z.string().uuid('Invalid site ID format'),
  slug: z.string().min(1, 'Slug is required').max(255, 'Slug too long'),
  name: z.string().min(1, 'Name is required').max(255, 'Name too long'),
  parentId: z.string().uuid('Invalid parent ID format').optional(),
});

export const UpdateCategorySchema = z.object({
  slug: z.string().min(1, 'Slug is required').max(255, 'Slug too long').optional(),
  name: z.string().min(1, 'Name is required').max(255, 'Name too long').optional(),
  parentId: z.string().uuid('Invalid parent ID format').optional(),
});

// Query parameter schemas
export const GetProductsQuerySchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID format'),
  siteId: z.string().uuid('Invalid site ID format').optional(),
  categoryId: z.string().uuid('Invalid category ID format').optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).optional(),
  offset: z.string().regex(/^\d+$/).transform(Number).optional(),
});

export const GetCategoriesQuerySchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID format'),
  siteId: z.string().uuid('Invalid site ID format'),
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

export const CategoryResponseSchema = z.object({
  category: CategorySchema,
});

export const CategoriesResponseSchema = z.object({
  categories: z.array(CategorySchema),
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
export type Category = z.infer<typeof CategorySchema>;
export type CreateCategory = z.infer<typeof CreateCategorySchema>;
export type UpdateCategory = z.infer<typeof UpdateCategorySchema>;
export type Tenant = z.infer<typeof TenantSchema>;
export type CreateTenant = z.infer<typeof CreateTenantSchema>;
export type User = z.infer<typeof UserSchema>;
export type CreateUser = z.infer<typeof CreateUserSchema>;
export type Login = z.infer<typeof LoginSchema>;
export type Register = z.infer<typeof RegisterSchema>;
export type RefreshToken = z.infer<typeof RefreshTokenSchema>;
export type AuthResponse = z.infer<typeof AuthResponseSchema>;
export type JWTPayload = z.infer<typeof JWTPayloadSchema>;
export type GetProductsQuery = z.infer<typeof GetProductsQuerySchema>;
export type GetCategoriesQuery = z.infer<typeof GetCategoriesQuerySchema>;
export type ProductResponse = z.infer<typeof ProductResponseSchema>;
export type ProductsResponse = z.infer<typeof ProductsResponseSchema>;
export type CategoryResponse = z.infer<typeof CategoryResponseSchema>;
export type CategoriesResponse = z.infer<typeof CategoriesResponseSchema>;
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

// Images schemas
export const ImageSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  siteId: z.string().uuid(),
  r2Key: z.string(),
  name: z.string(),
  contentType: z.string(),
  sizeBytes: z.number().int().min(0),
  createdAt: z.number().int().positive(),
});

export const ImageResponseSchema = z.object({
  image: ImageSchema,
});

export const ImagesResponseSchema = z.object({
  images: z.array(ImageSchema),
  total: z.number().int().min(0).optional(),
});

export const UploadImageQuerySchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID format'),
  siteId: z.string().uuid('Invalid site ID format'),
  name: z.string().optional(),
});

export const GetImagesQuerySchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID format'),
  siteId: z.string().uuid('Invalid site ID format').optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).optional(),
  offset: z.string().regex(/^\d+$/).transform(Number).optional(),
});

export const RawImageParamsSchema = z.object({
  id: z.string().uuid('Invalid image ID format'),
});

export type Image = z.infer<typeof ImageSchema>;
export type ImageResponse = z.infer<typeof ImageResponseSchema>;
export type ImagesResponse = z.infer<typeof ImagesResponseSchema>;
export type UploadImageQuery = z.infer<typeof UploadImageQuerySchema>;
export type GetImagesQuery = z.infer<typeof GetImagesQuerySchema>;
export type RawImageParams = z.infer<typeof RawImageParamsSchema>;
