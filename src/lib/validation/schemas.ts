import { z } from 'zod';

// Product schemas
export const ProductSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  siteId: z.string().uuid(),
  categoryId: z.string().uuid(),
  slug: z.string().min(1, 'Slug is required').max(255, 'Slug too long'),
  title: z.string().min(1, 'Title is required').max(255, 'Title too long'),
  description: z.string().nullable().optional(),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  mainImageId: z.string().uuid().nullable().optional(),
  priceAmountCents: z.number().int().min(0),
  currencyCode: z.string().length(3),
  sku: z.string().min(1),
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
  description: z.string().nullable().optional(),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  mainImageId: z.string().uuid('Invalid image ID format').nullable().optional(),
  priceAmountCents: z.number().int().min(0, 'Price must be >= 0'), // Price in cents (required)
  currencyCode: z.string().length(3).optional().default('USD'), // Currency code
  sku: z.string().min(1, 'SKU is required'), // SKU (required)
  initialQuantity: z.number().int().min(-1).optional(), // Initial inventory quantity (-1 = unlimited, undefined = no inventory record)
});

export const UpdateProductSchema = z.object({
  categoryId: z.string().uuid('Invalid category ID format').optional(),
  slug: z.string().min(1, 'Slug is required').max(255, 'Slug too long').optional(),
  title: z.string().min(1, 'Title is required').max(255, 'Title too long').optional(),
  description: z.string().nullable().optional(),
  status: z.enum(['draft', 'active', 'archived']).optional(),
  mainImageId: z.string().uuid('Invalid image ID format').nullable().optional(),
  priceAmountCents: z.number().int().min(0).optional(),
  currencyCode: z.string().length(3).optional(),
  sku: z.string().min(1).optional(),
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

// Showcase schemas
export const ShowcaseSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  siteId: z.string().uuid(),
  imageIds: z.array(z.string().uuid()), // Array of image UUIDs
  createdAt: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
});

export const CreateShowcaseSchema = z.object({
  siteId: z.string().uuid('Invalid site ID format'),
  imageIds: z.array(z.string().uuid('Invalid image ID format')).default([]), // Array of image UUIDs
});

export const UpdateShowcaseSchema = z.object({
  imageIds: z.array(z.string().uuid('Invalid image ID format')).optional(), // Array of image UUIDs
});

export const GetShowcaseQuerySchema = z.object({
  siteId: z.string().uuid('Invalid site ID format'),
});

export const ShowcaseResponseSchema = z.object({
  showcase: ShowcaseSchema,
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
export type Showcase = z.infer<typeof ShowcaseSchema>;
export type CreateShowcase = z.infer<typeof CreateShowcaseSchema>;
export type UpdateShowcase = z.infer<typeof UpdateShowcaseSchema>;
export type GetShowcaseQuery = z.infer<typeof GetShowcaseQuerySchema>;
export type ShowcaseResponse = z.infer<typeof ShowcaseResponseSchema>;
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

// Address schemas
export const AddressSchema = z.object({
  street: z.string().min(1, 'Street is required'),
  street2: z.string().optional(),
  city: z.string().min(1, 'City is required'),
  state: z.string().min(1, 'State is required'),
  zip: z.string().min(1, 'Zip code is required'),
  country: z.string().min(2).max(3, 'Country code must be 2-3 characters (ISO code)'),
});

// Order item schemas (for request - NO prices)
export const CreateOrderItemSchema = z.object({
  productId: z.string().uuid('Invalid product ID format'),
  quantity: z.number().int().positive('Quantity must be greater than 0'),
  // NOTE: unitPriceCents is NOT included - backend fetches from database
});

// Order schemas
export const OrderSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  siteId: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  orderNumber: z.string(),
  status: z.enum(['pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']),
  currencyCode: z.string().length(3),
  subtotalCents: z.number().int().min(0),
  taxCents: z.number().int().min(0),
  shippingCents: z.number().int().min(0),
  discountCents: z.number().int().min(0),
  totalCents: z.number().int().min(0),
  customerEmail: z.string().email(),
  customerName: z.string().min(1),
  shippingAddress: AddressSchema,
  billingAddress: AddressSchema,
    notes: z.string().nullable(),
    stripePaymentIntentId: z.string().nullable(),
    paymentStatus: z.enum(['unpaid', 'pending', 'succeeded', 'failed', 'refunded']).nullable(),
    stripeFeeCents: z.number().int().min(0).nullable(),
    createdAt: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
  cancelledAt: z.number().int().positive().nullable(),
});

export const CreateOrderSchema = z.object({
  siteId: z.string().uuid('Invalid site ID format'),
  items: z.array(CreateOrderItemSchema).min(1, 'At least one item is required'),
  customerEmail: z.string().email('Invalid email format'),
  customerName: z.string().min(1, 'Customer name is required'),
  shippingAddress: AddressSchema,
  billingAddress: AddressSchema,
  taxCents: z.number().int().min(0).optional(), // Optional - backend will calculate using Stripe Tax API if not provided
  shippingCents: z.number().int().min(0).optional(),
  discountCents: z.number().int().min(0).optional(),
  currencyCode: z.string().length(3).optional().default('USD'),
  notes: z.string().optional(),
  // NOTE: subtotalCents and totalCents are NOT in request - backend calculates
});

export const UpdateOrderStatusSchema = z.object({
  status: z.enum(['pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']),
  notes: z.string().optional(),
});

export const CancelOrderSchema = z.object({
  reason: z.string().optional(),
});

export const OrderItemSchema = z.object({
  id: z.string().uuid(),
  orderId: z.string().uuid(),
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
  unitPriceCents: z.number().int().min(0),
  totalPriceCents: z.number().int().min(0),
  productTitle: z.string(),
  createdAt: z.number().int().positive(),
});

// Order query schemas
export const GetOrdersQuerySchema = z.object({
  siteId: z.string().uuid('Invalid site ID format').optional(),
  status: z.enum(['pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']).optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).optional(),
  offset: z.string().regex(/^\d+$/).transform(Number).optional(),
});

export const GetOrderParamsSchema = z.object({
  id: z.string().uuid('Invalid order ID format'),
});

// Order response schemas
export const OrderResponseSchema = z.object({
  order: OrderSchema,
});

export const OrderWithItemsResponseSchema = z.object({
  order: OrderSchema,
  items: z.array(OrderItemSchema),
});

export const OrdersResponseSchema = z.object({
  orders: z.array(OrderSchema),
  total: z.number().int().min(0).optional(),
  limit: z.number().int().min(0).optional(),
  offset: z.number().int().min(0).optional(),
});

// Payment schemas
export const ConfirmPaymentSchema = z.object({
  paymentIntentId: z.string().min(1, 'Payment intent ID is required'),
});

export const TenantParamsSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID format'),
});

export const FinanceBalanceEntrySchema = z.object({
  amount: z.number(),
  currency: z.string().length(3),
});

export const FinancePayoutSchema = z.object({
  id: z.string(),
  amount: z.number(),
  currency: z.string().length(3),
  status: z.string(),
  arrivalDate: z.number().int(),
  created: z.number().int(),
  method: z.enum(['standard', 'instant']),
  description: z.string().nullable().optional(),
  statementDescriptor: z.string().nullable().optional(),
});

export const FinanceTransactionSchema = z.object({
  id: z.string(),
  amount: z.number(),
  currency: z.string().length(3),
  type: z.string(),
  created: z.number().int(),
  description: z.string().nullable().optional(),
  fee: z.number().nullable().optional(),
  net: z.number().nullable().optional(),
});

export const FinanceSnapshotSchema = z.object({
  fetchedAt: z.number().int(),
  balances: z.object({
    pending: z.array(FinanceBalanceEntrySchema),
    available: z.array(FinanceBalanceEntrySchema),
    instantAvailable: z.array(FinanceBalanceEntrySchema),
  }),
  payouts: z.array(FinancePayoutSchema),
  transactions: z.array(FinanceTransactionSchema),
});

export const CreateConnectedAccountSchema = z.object({
  email: z.string().email('Invalid email format').optional(),
  country: z.string().length(2, 'Country must be 2-letter ISO code').optional(),
  businessType: z.enum(['individual', 'company']).optional(),
  defaultCurrency: z.string().length(3).optional(),
  metadata: z.record(z.string(), z.string()).optional(),
  tosAcceptanceIp: z.string().optional(),
});

export const StripeAccountOverviewSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  stripeAccountId: z.string(),
  status: z.string(),
  chargesEnabled: z.boolean(),
  payoutsEnabled: z.boolean(),
  detailsSubmitted: z.boolean(),
  capabilities: z.record(z.string(), z.string()).optional(),
  requirements: z.object({
    currentlyDue: z.array(z.string()),
    disabledReason: z.string().nullable(),
    dueBy: z.number().int().nullable(),
  }),
  lastOnboarding: z
    .object({
      url: z.string().url().nullable(),
      createdAt: z.number().int().nullable(),
    })
    .nullable(),
  snapshotUpdatedAt: z.number().int().nullable(),
  financeSnapshot: FinanceSnapshotSchema.nullable(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
});

export const StripeAccountResponseSchema = z.object({
  account: StripeAccountOverviewSchema,
});

export const CreateOnboardingLinkSchema = z.object({
  returnUrl: z.string().url().optional(),
  refreshUrl: z.string().url().optional(),
  collect: z.enum(['eventually_due', 'currently_due']).optional(),
});

export const StripeOnboardingLinkResponseSchema = z.object({
  url: z.string().url(),
  expiresAt: z.number().int(),
  state: z.string(),
  returnUrl: z.string().url(),
  refreshUrl: z.string().url(),
});

export const FinanceSnapshotResponseSchema = z.object({
  snapshot: FinanceSnapshotSchema,
  stale: z.boolean().optional().default(false),
});

export const ForceRefreshQuerySchema = z.object({
  forceRefresh: z
    .string()
    .optional()
    .transform((value) => value === 'true'),
});

export const CreatePayoutSchema = z.object({
  amount: z.number().int().positive('Amount must be greater than zero'),
  currency: z.string().length(3),
  method: z.enum(['standard', 'instant']).optional(),
  statementDescriptor: z.string().max(22).optional(),
  description: z.string().optional(),
  metadata: z.record(z.string(), z.string()).optional(),
});

export const PayoutResponseSchema = z.object({
  payout: z.object({
    id: z.string(),
    amount: z.number().int(),
    currency: z.string().length(3),
    status: z.string(),
    arrivalDate: z.number().int(),
    created: z.number().int(),
    method: z.enum(['standard', 'instant']).nullable(),
    description: z.string().nullable(),
    statementDescriptor: z.string().nullable(),
  }),
  snapshot: FinanceSnapshotSchema.nullable(),
});

export const PaymentIntentResponseSchema = z.object({
  clientSecret: z.string(),
  id: z.string(),
});

export const OrderWithPaymentResponseSchema = z.object({
  order: OrderSchema,
  paymentIntent: PaymentIntentResponseSchema.optional(),
  paymentTotalCents: z.number().int().min(0), // Final payment amount (includes Stripe fee if customer pays)
});

// Type exports
export type Address = z.infer<typeof AddressSchema>;
export type CreateOrderItem = z.infer<typeof CreateOrderItemSchema>;
export type Order = z.infer<typeof OrderSchema>;
export type CreateOrder = z.infer<typeof CreateOrderSchema>;
export type UpdateOrderStatus = z.infer<typeof UpdateOrderStatusSchema>;
export type CancelOrder = z.infer<typeof CancelOrderSchema>;
export type OrderItem = z.infer<typeof OrderItemSchema>;
export type GetOrdersQuery = z.infer<typeof GetOrdersQuerySchema>;
export type GetOrderParams = z.infer<typeof GetOrderParamsSchema>;
export type OrderResponse = z.infer<typeof OrderResponseSchema>;
export type OrderWithItemsResponse = z.infer<typeof OrderWithItemsResponseSchema>;
export type OrdersResponse = z.infer<typeof OrdersResponseSchema>;
export type ConfirmPayment = z.infer<typeof ConfirmPaymentSchema>;
export type PaymentIntentResponse = z.infer<typeof PaymentIntentResponseSchema>;
export type OrderWithPaymentResponse = z.infer<typeof OrderWithPaymentResponseSchema>;
export type TenantParams = z.infer<typeof TenantParamsSchema>;
export type FinanceSnapshotResponse = z.infer<typeof FinanceSnapshotResponseSchema>;
export type PayoutResponse = z.infer<typeof PayoutResponseSchema>;
export type FinanceSnapshot = z.infer<typeof FinanceSnapshotSchema>;
export type StripeAccountOverview = z.infer<typeof StripeAccountOverviewSchema>;
export type CreateConnectedAccount = z.infer<typeof CreateConnectedAccountSchema>;
export type CreateOnboardingLink = z.infer<typeof CreateOnboardingLinkSchema>;
export type CreatePayout = z.infer<typeof CreatePayoutSchema>;

// Inventory schemas
export const InventorySchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  siteId: z.string().uuid(),
  productId: z.string().uuid(),
  quantity: z.number().int().min(-1), // -1 represents unlimited inventory
  safetyStock: z.number().int().min(0),
});

export const CreateInventorySchema = z.object({
  productId: z.string().uuid('Invalid product ID format'),
  quantity: z.number().int().min(-1, 'Quantity must be >= -1 (-1 = unlimited)'),
  safetyStock: z.number().int().min(0).optional().default(0),
});

export const UpdateInventorySchema = z.object({
  quantity: z.number().int().min(-1, 'Quantity must be >= -1 (-1 = unlimited)').optional(),
  safetyStock: z.number().int().min(0).optional(),
});

export const InventoryResponseSchema = z.object({
  inventory: InventorySchema,
});

export const InventoriesResponseSchema = z.object({
  inventories: z.array(InventorySchema),
  total: z.number().int().min(0).optional(),
});

// Inventory query schemas
export const GetInventoriesQuerySchema = z.object({
  siteId: z.string().uuid('Invalid site ID format').optional(),
  productId: z.string().uuid('Invalid product ID format').optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).optional(),
  offset: z.string().regex(/^\d+$/).transform(Number).optional(),
});

export const GetInventoryParamsSchema = z.object({
  productId: z.string().uuid('Invalid product ID format'),
});

// Type exports
export type Inventory = z.infer<typeof InventorySchema>;
export type CreateInventory = z.infer<typeof CreateInventorySchema>;
export type UpdateInventory = z.infer<typeof UpdateInventorySchema>;
export type InventoryResponse = z.infer<typeof InventoryResponseSchema>;
export type InventoriesResponse = z.infer<typeof InventoriesResponseSchema>;
export type GetInventoriesQuery = z.infer<typeof GetInventoriesQuerySchema>;
export type GetInventoryParams = z.infer<typeof GetInventoryParamsSchema>;

// Tenant Tax Settings schemas
export const TenantTaxSettingsSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  enabledStates: z.array(z.string().length(2)), // Array of state codes: ["CA", "NY", "TX"]
  taxCalculationMethod: z.enum(['manual', 'stripe_tax']),
  createdAt: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
});

export const UpdateTenantTaxSettingsSchema = z.object({
  enabledStates: z.array(z.string().length(2)).optional(), // Array of state codes
  taxCalculationMethod: z.enum(['manual', 'stripe_tax']).optional(),
});

export const TenantTaxSettingsResponseSchema = z.object({
  settings: TenantTaxSettingsSchema,
});

// Tenant Payment Settings schemas
export const TenantPaymentSettingsSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  stripeFeeHandling: z.enum(['tenant_absorbs', 'customer_pays']),
  createdAt: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
});

export const UpdateTenantPaymentSettingsSchema = z.object({
  stripeFeeHandling: z.enum(['tenant_absorbs', 'customer_pays']),
});

export const TenantPaymentSettingsResponseSchema = z.object({
  settings: TenantPaymentSettingsSchema,
});
