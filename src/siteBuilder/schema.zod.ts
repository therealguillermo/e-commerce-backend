// src/siteBuilder/schema.zod.ts
// Zod runtime schemas mirroring builderSchema.ts

import { z } from 'zod';

// ──────────────────────────────────────────────────────────────────────────────
//  BASIC & SHARED TYPES
// ──────────────────────────────────────────────────────────────────────────────

const uuidSchema = z.string().uuid();

const breakpointSchema = z.enum(['mobile', 'tablet', 'desktop']);

// Helper function to create responsive schemas
function createResponsiveSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z.union([
    valueSchema,
    z.object({
      mobile: valueSchema.optional(),
      tablet: valueSchema.optional(),
      desktop: valueSchema.optional(),
    }),
  ]);
}

const siteThemeSchema = z.enum(['light', 'dark', 'minimal', 'bold']);

const colorTokenSchema = z.union([
  z.enum([
    'bg.default',
    'bg.muted',
    'bg.emphasis',
    'fg.default',
    'fg.muted',
    'fg.emphasis',
    'accent.primary',
    'accent.secondary',
    'accent.success',
    'accent.warning',
    'accent.danger',
  ]),
  z.string(), // allow custom tokens
]);

const fontTokenSchema = z.union([
  z.enum(['system', 'serif', 'sans', 'display']),
  z.string(),
]);

const radiusTokenSchema = z.enum(['none', 'sm', 'md', 'lg', 'xl', 'full']);

const shadowTokenSchema = z.enum(['none', 'sm', 'md', 'lg']);

const spacingTokenSchema = z.enum(['none', 'xs', 'sm', 'md', 'lg', 'xl', '2xl']);

const widthTokenSchema = z.enum(['full', 'wide', 'narrow']);

// Section Background
const sectionBackgroundSchema: z.ZodType<
  | { type: 'none' }
  | { type: 'color'; color: z.infer<typeof colorTokenSchema> }
  | { type: 'gradient'; gradientToken: string }
  | {
      type: 'image';
      imageId: string;
      overlayColor?: z.infer<typeof colorTokenSchema>;
      overlayOpacity?: number;
    }
> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('none') }),
  z.object({
    type: z.literal('color'),
    color: colorTokenSchema,
  }),
  z.object({
    type: z.literal('gradient'),
    gradientToken: z.string(),
  }),
  z.object({
    type: z.literal('image'),
    imageId: z.string(),
    overlayColor: colorTokenSchema.optional(),
    overlayOpacity: z.number().min(0).max(1).optional(),
  }),
]);

// Section Style
const sectionStyleSchema = z.object({
  width: widthTokenSchema.optional(),
  alignment: createResponsiveSchema(z.enum(['left', 'center', 'right'])).optional(),
  padding: createResponsiveSchema(spacingTokenSchema).optional(),
  margin: createResponsiveSchema(spacingTokenSchema).optional(),
  borderRadius: radiusTokenSchema.optional(),
  shadow: shadowTokenSchema.optional(),
  background: sectionBackgroundSchema.optional(),
});

// Base Section
const baseSectionSchema = z.object({
  id: uuidSchema,
  visible: z.boolean().optional(),
  style: sectionStyleSchema.optional(),
  anchorId: z.string().optional(),
});

// ──────────────────────────────────────────────────────────────────────────────
//  NAVIGATION / HEADER / FOOTER
// ──────────────────────────────────────────────────────────────────────────────

const navLinkSchema = z.object({
  id: uuidSchema,
  label: z.string(),
  href: z.string(),
  newTab: z.boolean().optional(),
});

const announcementBarConfigSchema = z.object({
  id: uuidSchema,
  text: z.string(),
  href: z.string().optional(),
  dismissible: z.boolean().optional(),
  backgroundColor: colorTokenSchema.optional(),
  textColor: colorTokenSchema.optional(),
});

const headerVariantSchema = z.enum(['simple', 'centeredLogo', 'splitNav', 'megaNav']);

const headerConfigSchema = z.object({
  variant: headerVariantSchema,
  logoImageId: z.string().uuid().nullable().optional(),
  logoHref: z.string().optional(),
  navLinks: z.array(navLinkSchema),
  showSearch: z.boolean().optional(),
  showCart: z.boolean().optional(),
  showAuthLinks: z.boolean().optional(),
  sticky: z.boolean().optional(),
  transparentOnTop: z.boolean().optional(),
  height: createResponsiveSchema(z.enum(['sm', 'md', 'lg'])).optional(),
  announcementBar: announcementBarConfigSchema.nullable().optional(),
});

const footerColumnSchema = z.object({
  id: uuidSchema,
  title: z.string().optional(),
  links: z.array(navLinkSchema),
});

const footerVariantSchema = z.enum(['simple', 'multiColumn', 'compact']);

const socialLinkSchema = z.object({
  id: uuidSchema,
  platform: z.union([
    z.enum(['twitter', 'facebook', 'instagram', 'tiktok', 'youtube', 'github', 'linkedin']),
    z.string(),
  ]),
  href: z.string(),
});

const footerConfigSchema = z.object({
  variant: footerVariantSchema,
  columns: z.array(footerColumnSchema),
  showNewsletterSignup: z.boolean().optional(),
  newsletterHeading: z.string().optional(),
  newsletterDescription: z.string().optional(),
  socialLinks: z.array(socialLinkSchema).optional(),
  legalText: z.string().optional(),
});

// ──────────────────────────────────────────────────────────────────────────────
//  CONTENT SECTIONS
// ──────────────────────────────────────────────────────────────────────────────

// Hero Section
const heroVariantSchema = z.enum(['centered', 'split', 'imageBackground']);

const heroSectionSchema = baseSectionSchema.extend({
  kind: z.literal('hero'),
  variant: heroVariantSchema.optional(),
  eyebrow: z.string().optional(),
  heading: z.string(),
  subheading: z.string().optional(),
  primaryButton: z
    .object({
      label: z.string(),
      href: z.string(),
    })
    .optional(),
  secondaryButton: z
    .object({
      label: z.string(),
      href: z.string(),
    })
    .optional(),
  imageId: z.string().uuid().nullable().optional(),
  mediaAlignment: z.enum(['left', 'right']).optional(),
  align: createResponsiveSchema(z.enum(['left', 'center', 'right'])).optional(),
});

// Showcase Section
const showcaseSectionSchema = baseSectionSchema.extend({
  kind: z.literal('showcase'),
  title: z.string(),
  subtitle: z.string().optional(),
  highlightProductIds: z.array(z.string().uuid()).optional(),
  backgroundVariant: z.enum(['image', 'solid', 'gradient']).optional(),
  badgeText: z.string().optional(),
  imageId: z.string().uuid().nullable().optional(),
  showPrimaryButton: z.boolean().optional(),
  primaryButtonLabel: z.string().optional(),
  primaryButtonHref: z.string().optional(),
});

// Product Source
const productSourceSchema: z.ZodType<
  | { mode: 'all' }
  | { mode: 'category'; categoryId: string }
  | { mode: 'manual'; productIds: string[] }
  | { mode: 'search'; query: string }
  | { mode: 'tag'; tag: string }
> = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('all') }),
  z.object({
    mode: z.literal('category'),
    categoryId: z.string().uuid(),
  }),
  z.object({
    mode: z.literal('manual'),
    productIds: z.array(z.string().uuid()),
  }),
  z.object({
    mode: z.literal('search'),
    query: z.string(),
  }),
  z.object({
    mode: z.literal('tag'),
    tag: z.string(),
  }),
]);

// Product Listing Section
const productViewModeSchema = z.enum(['grid', 'list', 'carousel']);

const productListingSectionSchema = baseSectionSchema.extend({
  kind: z.literal('productListing'),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  source: productSourceSchema,
  viewMode: productViewModeSchema,
  columns: createResponsiveSchema(z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])).optional(),
  cardVariant: z.enum(['compact', 'detailed', 'minimal']).optional(),
  showFilters: z.boolean().optional(),
  showSort: z.boolean().optional(),
  showPagination: z.boolean().optional(),
  itemsPerPage: z.number().int().positive().optional(),
});

// Category Source
const categorySourceSchema: z.ZodType<
  | { mode: 'all' }
  | { mode: 'childrenOf'; parentCategoryId: string }
  | { mode: 'manual'; categoryIds: string[] }
> = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('all') }),
  z.object({
    mode: z.literal('childrenOf'),
    parentCategoryId: z.string().uuid(),
  }),
  z.object({
    mode: z.literal('manual'),
    categoryIds: z.array(z.string().uuid()),
  }),
]);

// Category Nav Section
const categoryNavSectionSchema = baseSectionSchema.extend({
  kind: z.literal('categoryNav'),
  title: z.string().optional(),
  source: categorySourceSchema,
  orientation: createResponsiveSchema(z.enum(['horizontal', 'vertical'])),
  showIcons: z.boolean().optional(),
  showCounts: z.boolean().optional(),
  collapsibleOnMobile: z.boolean().optional(),
  styleVariant: z.enum(['tabs', 'pills', 'list']).optional(),
});

// Feature List Section
const featureItemSchema = z.object({
  id: uuidSchema,
  icon: z.string().optional(),
  title: z.string(),
  body: z.string().optional(),
});

const featureListSectionSchema = baseSectionSchema.extend({
  kind: z.literal('featureList'),
  heading: z.string().optional(),
  subheading: z.string().optional(),
  layout: z.enum(['grid', 'horizontal']).optional(),
  columns: createResponsiveSchema(z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])).optional(),
  features: z.array(featureItemSchema),
});

// Image Gallery Section
const imageGallerySectionSchema = baseSectionSchema.extend({
  kind: z.literal('imageGallery'),
  heading: z.string().optional(),
  subheading: z.string().optional(),
  imageIds: z.array(z.string().uuid()),
  layout: z.enum(['grid', 'masonry', 'carousel']).optional(),
  columns: createResponsiveSchema(z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])).optional(),
  showCaptions: z.boolean().optional(),
});

// Testimonials Section
const testimonialItemSchema = z.object({
  id: uuidSchema,
  quote: z.string(),
  authorName: z.string(),
  authorRole: z.string().optional(),
  avatarImageId: z.string().uuid().optional(),
});

const testimonialsSectionSchema = baseSectionSchema.extend({
  kind: z.literal('testimonials'),
  heading: z.string().optional(),
  subheading: z.string().optional(),
  layout: z.enum(['grid', 'carousel']).optional(),
  items: z.array(testimonialItemSchema),
});

// Rich Text Section
const richTextFormatSchema = z.enum(['markdown', 'html']);

const richTextSectionSchema = baseSectionSchema.extend({
  kind: z.literal('richText'),
  heading: z.string().optional(),
  body: z.string(),
  format: richTextFormatSchema.optional(),
});

// Call to Action Section
const callToActionSectionSchema = baseSectionSchema.extend({
  kind: z.literal('callToAction'),
  heading: z.string(),
  body: z.string().optional(),
  primaryButton: z.object({
    label: z.string(),
    href: z.string(),
  }),
  secondaryButton: z
    .object({
      label: z.string(),
      href: z.string(),
    })
    .optional(),
  align: createResponsiveSchema(z.enum(['left', 'center', 'right'])).optional(),
});

// Newsletter Signup Section
const newsletterSignupSectionSchema = baseSectionSchema.extend({
  kind: z.literal('newsletterSignup'),
  heading: z.string(),
  body: z.string().optional(),
  placeholderEmail: z.string().optional(),
  submitLabel: z.string().optional(),
  successMessage: z.string().optional(),
});

// Contact Form Section
const contactFieldTypeSchema = z.enum(['text', 'email', 'textarea', 'select', 'checkbox']);

const contactFormFieldSchema = z.object({
  id: uuidSchema,
  label: z.string(),
  name: z.string(),
  type: contactFieldTypeSchema,
  required: z.boolean().optional(),
  options: z.array(z.string()).optional(),
});

const contactFormSectionSchema = baseSectionSchema.extend({
  kind: z.literal('contactForm'),
  heading: z.string(),
  body: z.string().optional(),
  fields: z.array(contactFormFieldSchema),
  submitLabel: z.string().optional(),
  successMessage: z.string().optional(),
});

// Custom HTML Section
const customHtmlSectionSchema = baseSectionSchema.extend({
  kind: z.literal('customHtml'),
  html: z.string(),
});

// ──────────────────────────────────────────────────────────────────────────────
//  LAYOUT PRIMITIVES
// ──────────────────────────────────────────────────────────────────────────────

// Note: These will be recursive, so we need to define sectionSchema after all sections
// We'll use z.lazy() for the recursive parts

const rowSectionSchema: z.ZodType<any> = baseSectionSchema.extend({
  kind: z.literal('row'),
  gap: spacingTokenSchema.optional(),
  alignItems: createResponsiveSchema(
    z.enum(['start', 'center', 'end', 'stretch'])
  ).optional(),
  justify: createResponsiveSchema(
    z.enum(['start', 'center', 'end', 'space-between', 'space-around'])
  ).optional(),
  children: z.lazy(() => z.array(sectionSchema)),
});

const columnSectionSchema: z.ZodType<any> = baseSectionSchema.extend({
  kind: z.literal('column'),
  gap: spacingTokenSchema.optional(),
  alignItems: createResponsiveSchema(
    z.enum(['start', 'center', 'end', 'stretch'])
  ).optional(),
  children: z.lazy(() => z.array(sectionSchema)),
});

const sidebarLayoutSectionSchema: z.ZodType<any> = baseSectionSchema.extend({
  kind: z.literal('sidebarLayout'),
  sidebarPosition: z.enum(['left', 'right']),
  sidebarWidth: z.enum(['sm', 'md', 'lg']).optional(),
  gap: spacingTokenSchema.optional(),
  sidebar: z.lazy(() => sectionSchema),
  main: z.lazy(() => sectionSchema),
});

const sectionGroupSchema: z.ZodType<any> = baseSectionSchema.extend({
  kind: z.literal('sectionGroup'),
  label: z.string().optional(),
  sections: z.lazy(() => z.array(sectionSchema)),
});

// ──────────────────────────────────────────────────────────────────────────────
//  MASTER SECTION UNION
// ──────────────────────────────────────────────────────────────────────────────

export const sectionSchema: z.ZodType<any> = z.discriminatedUnion('kind', [
  heroSectionSchema,
  showcaseSectionSchema,
  productListingSectionSchema,
  categoryNavSectionSchema,
  featureListSectionSchema,
  imageGallerySectionSchema,
  testimonialsSectionSchema,
  richTextSectionSchema,
  callToActionSectionSchema,
  newsletterSignupSectionSchema,
  contactFormSectionSchema,
  customHtmlSectionSchema,
  rowSectionSchema,
  columnSectionSchema,
  sidebarLayoutSectionSchema,
  sectionGroupSchema,
]);

// ──────────────────────────────────────────────────────────────────────────────
//  PAGE & SITE CONFIG
// ──────────────────────────────────────────────────────────────────────────────

const pageSEOSchema = z.object({
  title: z.string().optional(),
  metaDescription: z.string().optional(),
  noIndex: z.boolean().optional(),
});

const pageLayoutSettingsSchema = z.object({
  maxWidth: widthTokenSchema.optional(),
  background: sectionBackgroundSchema.optional(),
});

export const pageConfigSchema = z.object({
  id: uuidSchema,
  path: z.string(),
  title: z.string(),
  seo: pageSEOSchema.optional(),
  layout: pageLayoutSettingsSchema.optional(),
  sections: z.array(sectionSchema),
});

export const siteConfigSchema = z.object({
  version: z.literal(1),
  theme: siteThemeSchema,
  colors: z
    .object({
      primary: z.string().optional(),
      secondary: z.string().optional(),
      accent: z.string().optional(),
      background: z.string().optional(),
      foreground: z.string().optional(),
    })
    .optional(),
  typography: z
    .object({
      headingFont: fontTokenSchema.optional(),
      bodyFont: fontTokenSchema.optional(),
      baseFontSize: z.enum(['sm', 'md', 'lg']).optional(),
    })
    .optional(),
  header: headerConfigSchema,
  footer: footerConfigSchema,
  pages: z.array(pageConfigSchema),
});

// ──────────────────────────────────────────────────────────────────────────────
//  EXPORTED TYPES (inferred from schemas)
// ──────────────────────────────────────────────────────────────────────────────

export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type PageConfig = z.infer<typeof pageConfigSchema>;
export type SectionConfig = z.infer<typeof sectionSchema>;

