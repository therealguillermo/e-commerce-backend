// src/siteBuilder/builderSchema.ts

//
// ──────────────────────────────────────────────────────────────────────────────
//  BASIC & SHARED TYPES
// ──────────────────────────────────────────────────────────────────────────────
//

export type UUID = string;

/**
 * Breakpoints for responsive options
 */
export type Breakpoint = "mobile" | "tablet" | "desktop";

/**
 * Helper: a value that can either be a single thing,
 * or an object of per-breakpoint overrides.
 */
export type Responsive<T> = T | { mobile?: T; tablet?: T; desktop?: T };

export type SiteTheme = "light" | "dark" | "minimal" | "bold";

/**
 * Design tokens – these should map to your design system / Tailwind / CSS vars.
 */
export type ColorToken =
  | "bg.default"
  | "bg.muted"
  | "bg.emphasis"
  | "fg.default"
  | "fg.muted"
  | "fg.emphasis"
  | "accent.primary"
  | "accent.secondary"
  | "accent.success"
  | "accent.warning"
  | "accent.danger"
  | string; // allow custom tokens

export type FontToken = "system" | "serif" | "sans" | "display" | string;

export type RadiusToken = "none" | "sm" | "md" | "lg" | "xl" | "full";
export type ShadowToken = "none" | "sm" | "md" | "lg";
export type SpacingToken = "none" | "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
export type WidthToken = "full" | "wide" | "narrow";

/**
 * Background options for any section container.
 */
export type SectionBackground =
  | {
      type: "none";
    }
  | {
      type: "color";
      color: ColorToken;
    }
  | {
      type: "gradient";
      gradientToken: string; // e.g. "heroGradient"
    }
  | {
      type: "image";
      imageId: string; // reference to your images table / R2
      overlayColor?: ColorToken;
      overlayOpacity?: number; // 0–1
    };

/**
 * Common container styling for sections.
 */
export type SectionStyle = {
  width?: WidthToken; // full-width, wide container, narrow container
  alignment?: Responsive<"left" | "center" | "right">;
  padding?: Responsive<SpacingToken>;
  margin?: Responsive<SpacingToken>;
  borderRadius?: RadiusToken;
  shadow?: ShadowToken;
  background?: SectionBackground;
};

/**
 * Base type for all sections.
 */
export type BaseSection = {
  id: UUID;
  visible?: boolean;
  style?: SectionStyle;
  anchorId?: string; // for in-page anchors (#about, etc.)
};

//
// ──────────────────────────────────────────────────────────────────────────────
//  NAVIGATION / HEADER / FOOTER
// ──────────────────────────────────────────────────────────────────────────────
//

export type NavLink = {
  id: UUID;
  label: string;
  href: string;
  newTab?: boolean;
};

export type AnnouncementBarConfig = {
  id: UUID;
  text: string;
  href?: string;
  dismissible?: boolean;
  backgroundColor?: ColorToken;
  textColor?: ColorToken;
};

export type HeaderVariant = "simple" | "centeredLogo" | "splitNav" | "megaNav";

export type HeaderConfig = {
  variant: HeaderVariant;
  logoImageId?: string | null;
  logoHref?: string;
  navLinks: NavLink[];
  showSearch?: boolean;
  showCart?: boolean;
  showAuthLinks?: boolean;
  sticky?: boolean;
  transparentOnTop?: boolean;
  height?: Responsive<"sm" | "md" | "lg">;
  announcementBar?: AnnouncementBarConfig | null;
};

export type FooterColumn = {
  id: UUID;
  title?: string;
  links: NavLink[];
};

export type FooterVariant = "simple" | "multiColumn" | "compact";

export type SocialLink = {
  id: UUID;
  platform:
    | "twitter"
    | "facebook"
    | "instagram"
    | "tiktok"
    | "youtube"
    | "github"
    | "linkedin"
    | string;
  href: string;
};

export type FooterConfig = {
  variant: FooterVariant;
  columns: FooterColumn[];
  showNewsletterSignup?: boolean;
  newsletterHeading?: string;
  newsletterDescription?: string;
  socialLinks?: SocialLink[];
  legalText?: string; // e.g. "© 2025 Shop Name. All rights reserved."
};

//
// ──────────────────────────────────────────────────────────────────────────────
//  SITE CONFIG & PAGES
// ──────────────────────────────────────────────────────────────────────────────
//

export type SiteConfig = {
  /**
   * Schema version for migrations.
   */
  version: 1;

  theme: SiteTheme;
  colors?: {
    primary?: string;
    secondary?: string;
    accent?: string;
    background?: string;
    foreground?: string;
  };
  typography?: {
    headingFont?: FontToken;
    bodyFont?: FontToken;
    baseFontSize?: "sm" | "md" | "lg";
  };

  header: HeaderConfig;
  footer: FooterConfig;

  pages: PageConfig[];
};

export type PageSEO = {
  title?: string;
  metaDescription?: string;
  noIndex?: boolean;
};

export type PageLayoutSettings = {
  maxWidth?: WidthToken;
  background?: SectionBackground;
};

export type PageConfig = {
  id: UUID;
  path: string; // "/", "/shop", "/about", etc.
  title: string;
  seo?: PageSEO;
  layout?: PageLayoutSettings;
  sections: SectionConfig[];
};

//
// ──────────────────────────────────────────────────────────────────────────────
//  CONTENT SECTIONS
// ──────────────────────────────────────────────────────────────────────────────
//

// 1) HERO

export type HeroVariant = "centered" | "split" | "imageBackground";

export type HeroSection = BaseSection & {
  kind: "hero";
  variant?: HeroVariant;
  eyebrow?: string;
  heading: string;
  subheading?: string;
  primaryButton?: {
    label: string;
    href: string;
  };
  secondaryButton?: {
    label: string;
    href: string;
  };
  imageId?: string | null;
  mediaAlignment?: "left" | "right"; // for split variant
  align?: Responsive<"left" | "center" | "right">;
};

// 2) SHOWCASE

export type ShowcaseSection = BaseSection & {
  kind: "showcase";
  title: string;
  subtitle?: string;
  highlightProductIds?: string[]; // manual selection
  backgroundVariant?: "image" | "solid" | "gradient";
  badgeText?: string;
  imageId?: string | null;
  showPrimaryButton?: boolean;
  primaryButtonLabel?: string;
  primaryButtonHref?: string;
};

// 3) PRODUCT LISTING

export type ProductSource =
  | { mode: "all" }
  | { mode: "category"; categoryId: string }
  | { mode: "manual"; productIds: string[] }
  | { mode: "search"; query: string }
  | { mode: "tag"; tag: string };

export type ProductViewMode = "grid" | "list" | "carousel";

export type ProductListingSection = BaseSection & {
  kind: "productListing";
  title?: string;
  subtitle?: string;
  source: ProductSource;

  viewMode: ProductViewMode;
  columns?: Responsive<1 | 2 | 3 | 4>;
  cardVariant?: "compact" | "detailed" | "minimal";

  showFilters?: boolean;
  showSort?: boolean;
  showPagination?: boolean;
  itemsPerPage?: number;
};

// 4) CATEGORY NAV

export type CategorySource =
  | { mode: "all" }
  | { mode: "childrenOf"; parentCategoryId: string }
  | { mode: "manual"; categoryIds: string[] };

export type CategoryNavSection = BaseSection & {
  kind: "categoryNav";
  title?: string;
  source: CategorySource;
  orientation: Responsive<"horizontal" | "vertical">;
  showIcons?: boolean;
  showCounts?: boolean;
  collapsibleOnMobile?: boolean;
  styleVariant?: "tabs" | "pills" | "list";
};

// 5) FEATURE LIST

export type FeatureItem = {
  id: UUID;
  icon?: string; // icon token/name
  title: string;
  body?: string;
};

export type FeatureListSection = BaseSection & {
  kind: "featureList";
  heading?: string;
  subheading?: string;
  layout?: "grid" | "horizontal";
  columns?: Responsive<1 | 2 | 3 | 4>;
  features: FeatureItem[];
};

// 6) IMAGE GALLERY

export type ImageGallerySection = BaseSection & {
  kind: "imageGallery";
  heading?: string;
  subheading?: string;
  imageIds: string[];
  layout?: "grid" | "masonry" | "carousel";
  columns?: Responsive<1 | 2 | 3 | 4>;
  showCaptions?: boolean;
};

// 7) TESTIMONIALS

export type TestimonialItem = {
  id: UUID;
  quote: string;
  authorName: string;
  authorRole?: string;
  avatarImageId?: string;
};

export type TestimonialsSection = BaseSection & {
  kind: "testimonials";
  heading?: string;
  subheading?: string;
  layout?: "grid" | "carousel";
  items: TestimonialItem[];
};

// 8) RICH TEXT

export type RichTextFormat = "markdown" | "html";

export type RichTextSection = BaseSection & {
  kind: "richText";
  heading?: string;
  body: string;
  format?: RichTextFormat;
};

// 9) CALL TO ACTION

export type CallToActionSection = BaseSection & {
  kind: "callToAction";
  heading: string;
  body?: string;
  primaryButton: {
    label: string;
    href: string;
  };
  secondaryButton?: {
    label: string;
    href: string;
  };
  align?: Responsive<"left" | "center" | "right">;
};

// 10) NEWSLETTER SIGNUP

export type NewsletterSignupSection = BaseSection & {
  kind: "newsletterSignup";
  heading: string;
  body?: string;
  placeholderEmail?: string;
  submitLabel?: string;
  successMessage?: string;
};

// 11) CONTACT FORM

export type ContactFieldType =
  | "text"
  | "email"
  | "textarea"
  | "select"
  | "checkbox";

export type ContactFormField = {
  id: UUID;
  label: string;
  name: string; // form field name
  type: ContactFieldType;
  required?: boolean;
  options?: string[]; // for select / checkbox
};

export type ContactFormSection = BaseSection & {
  kind: "contactForm";
  heading: string;
  body?: string;
  fields: ContactFormField[];
  submitLabel?: string;
  successMessage?: string;
};

// 12) CUSTOM HTML (escape hatch – must be sanitized on render!)

export type CustomHtmlSection = BaseSection & {
  kind: "customHtml";
  html: string;
};

//
// ──────────────────────────────────────────────────────────────────────────────
//  LAYOUT PRIMITIVES
// ──────────────────────────────────────────────────────────────────────────────
//

export type RowSection = BaseSection & {
  kind: "row";
  gap?: SpacingToken;
  alignItems?: Responsive<"start" | "center" | "end" | "stretch">;
  justify?: Responsive<
    "start" | "center" | "end" | "space-between" | "space-around"
  >;
  children: SectionConfig[];
};

export type ColumnSection = BaseSection & {
  kind: "column";
  gap?: SpacingToken;
  alignItems?: Responsive<"start" | "center" | "end" | "stretch">;
  children: SectionConfig[];
};

export type SidebarLayoutSection = BaseSection & {
  kind: "sidebarLayout";
  sidebarPosition: "left" | "right";
  sidebarWidth?: "sm" | "md" | "lg";
  gap?: SpacingToken;
  sidebar: SectionConfig;
  main: SectionConfig;
};

export type SectionGroup = BaseSection & {
  kind: "sectionGroup";
  label?: string;
  sections: SectionConfig[];
};

//
// ──────────────────────────────────────────────────────────────────────────────
//  MASTER SECTION UNION
// ──────────────────────────────────────────────────────────────────────────────
//

export type SectionConfig =
  | HeroSection
  | ShowcaseSection
  | ProductListingSection
  | CategoryNavSection
  | FeatureListSection
  | ImageGallerySection
  | TestimonialsSection
  | RichTextSection
  | CallToActionSection
  | NewsletterSignupSection
  | ContactFormSection
  | CustomHtmlSection
  | RowSection
  | ColumnSection
  | SidebarLayoutSection
  | SectionGroup;
