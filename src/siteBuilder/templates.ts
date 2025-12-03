// src/siteBuilder/templates.ts
// Starter templates for SiteConfig

import { type SiteConfig } from './schema.zod';

/**
 * Generate a UUID (simple implementation for templates)
 */
function uuid(): string {
  return crypto.randomUUID();
}

/**
 * Minimal store template - basic homepage with hero, category nav, and product listing
 */
export function minimalStoreTemplate(): SiteConfig {
  const heroId = uuid();
  const categoryNavId = uuid();
  const productListingId = uuid();
  const sidebarId = uuid();
  const mainId = uuid();
  const sidebarLayoutId = uuid();
  const ctaId = uuid();
  const pageId = uuid();
  const navLink1Id = uuid();
  const navLink2Id = uuid();
  const footerCol1Id = uuid();
  const footerCol2Id = uuid();
  const footerLink1Id = uuid();
  const footerLink2Id = uuid();
  const socialLink1Id = uuid();

  return {
    version: 1,
    theme: 'light',
    colors: {
      primary: '#000000',
      secondary: '#666666',
      accent: '#0070f3',
      background: '#ffffff',
      foreground: '#000000',
    },
    typography: {
      headingFont: 'sans',
      bodyFont: 'sans',
      baseFontSize: 'md',
    },
    header: {
      variant: 'simple',
      logoImageId: null,
      logoHref: '/',
      navLinks: [
        {
          id: navLink1Id,
          label: 'Shop',
          href: '/shop',
        },
        {
          id: navLink2Id,
          label: 'About',
          href: '/about',
        },
      ],
      showSearch: true,
      showCart: true,
      showAuthLinks: true,
      sticky: true,
      transparentOnTop: false,
      height: 'md',
      announcementBar: null,
    },
    footer: {
      variant: 'multiColumn',
      columns: [
        {
          id: footerCol1Id,
          title: 'Shop',
          links: [
            {
              id: footerLink1Id,
              label: 'All Products',
              href: '/shop',
            },
          ],
        },
        {
          id: footerCol2Id,
          title: 'Company',
          links: [
            {
              id: footerLink2Id,
              label: 'About Us',
              href: '/about',
            },
          ],
        },
      ],
      showNewsletterSignup: false,
      socialLinks: [
        {
          id: socialLink1Id,
          platform: 'twitter',
          href: 'https://twitter.com',
        },
      ],
      legalText: '© 2025 Shop Name. All rights reserved.',
    },
    pages: [
      {
        id: pageId,
        path: '/',
        title: 'Home',
        seo: {
          title: 'Home - Shop Name',
          metaDescription: 'Welcome to our store',
        },
        layout: {
          maxWidth: 'wide',
        },
        sections: [
          {
            id: heroId,
            kind: 'hero',
            variant: 'centered',
            heading: 'Welcome to Our Store',
            subheading: 'Discover amazing products',
            primaryButton: {
              label: 'Shop Now',
              href: '/shop',
            },
            visible: true,
          },
          {
            id: sidebarLayoutId,
            kind: 'sidebarLayout',
            sidebarPosition: 'left',
            sidebarWidth: 'md',
            visible: true,
            sidebar: {
              id: sidebarId,
              kind: 'categoryNav',
              source: { mode: 'all' },
              orientation: 'vertical',
              showIcons: false,
              showCounts: true,
              collapsibleOnMobile: true,
              styleVariant: 'list',
              visible: true,
            },
            main: {
              id: mainId,
              kind: 'productListing',
              title: 'Featured Products',
              source: { mode: 'all' },
              viewMode: 'grid',
              columns: { mobile: 1, tablet: 2, desktop: 3 },
              cardVariant: 'detailed',
              showFilters: true,
              showSort: true,
              showPagination: true,
              itemsPerPage: 12,
              visible: true,
            },
          },
          {
            id: ctaId,
            kind: 'callToAction',
            heading: 'Ready to get started?',
            body: 'Browse our full catalog of products',
            primaryButton: {
              label: 'View All Products',
              href: '/shop',
            },
            align: 'center',
            visible: true,
          },
        ],
      },
    ],
  };
}

/**
 * Brand story template - emphasizes storytelling with hero, features, and testimonials
 */
export function brandStoryTemplate(): SiteConfig {
  const heroId = uuid();
  const featureListId = uuid();
  const feature1Id = uuid();
  const feature2Id = uuid();
  const feature3Id = uuid();
  const testimonialsId = uuid();
  const testimonial1Id = uuid();
  const testimonial2Id = uuid();
  const ctaId = uuid();
  const pageId = uuid();
  const navLink1Id = uuid();
  const navLink2Id = uuid();
  const navLink3Id = uuid();
  const footerCol1Id = uuid();
  const footerCol2Id = uuid();
  const footerLink1Id = uuid();
  const footerLink2Id = uuid();
  const footerLink3Id = uuid();
  const socialLink1Id = uuid();
  const socialLink2Id = uuid();

  return {
    version: 1,
    theme: 'minimal',
    colors: {
      primary: '#1a1a1a',
      secondary: '#666666',
      accent: '#0070f3',
      background: '#ffffff',
      foreground: '#1a1a1a',
    },
    typography: {
      headingFont: 'serif',
      bodyFont: 'sans',
      baseFontSize: 'md',
    },
    header: {
      variant: 'centeredLogo',
      logoImageId: null,
      logoHref: '/',
      navLinks: [
        {
          id: navLink1Id,
          label: 'Our Story',
          href: '/story',
        },
        {
          id: navLink2Id,
          label: 'Products',
          href: '/products',
        },
        {
          id: navLink3Id,
          label: 'Contact',
          href: '/contact',
        },
      ],
      showSearch: false,
      showCart: true,
      showAuthLinks: true,
      sticky: true,
      transparentOnTop: true,
      height: 'lg',
      announcementBar: null,
    },
    footer: {
      variant: 'simple',
      columns: [
        {
          id: footerCol1Id,
          title: 'Company',
          links: [
            {
              id: footerLink1Id,
              label: 'About',
              href: '/about',
            },
            {
              id: footerLink2Id,
              label: 'Contact',
              href: '/contact',
            },
            {
              id: footerLink3Id,
              label: 'Privacy',
              href: '/privacy',
            },
          ],
        },
        {
          id: footerCol2Id,
          title: 'Follow Us',
          links: [],
        },
      ],
      showNewsletterSignup: true,
      newsletterHeading: 'Stay Updated',
      newsletterDescription: 'Get the latest news and updates',
      socialLinks: [
        {
          id: socialLink1Id,
          platform: 'instagram',
          href: 'https://instagram.com',
        },
        {
          id: socialLink2Id,
          platform: 'facebook',
          href: 'https://facebook.com',
        },
      ],
      legalText: '© 2025 Brand Name. All rights reserved.',
    },
    pages: [
      {
        id: pageId,
        path: '/',
        title: 'Home',
        seo: {
          title: 'Home - Brand Name',
          metaDescription: 'Our brand story and mission',
        },
        layout: {
          maxWidth: 'narrow',
        },
        sections: [
          {
            id: heroId,
            kind: 'hero',
            variant: 'centered',
            heading: 'Our Story',
            subheading: 'Crafting quality products with passion and purpose',
            primaryButton: {
              label: 'Explore Products',
              href: '/products',
            },
            visible: true,
          },
          {
            id: featureListId,
            kind: 'featureList',
            heading: 'Why Choose Us',
            subheading: 'What sets us apart',
            layout: 'grid',
            columns: { mobile: 1, tablet: 2, desktop: 3 },
            features: [
              {
                id: feature1Id,
                title: 'Quality Crafted',
                body: 'Every product is made with attention to detail',
              },
              {
                id: feature2Id,
                title: 'Sustainable',
                body: 'Committed to environmental responsibility',
              },
              {
                id: feature3Id,
                title: 'Customer First',
                body: 'Your satisfaction is our priority',
              },
            ],
            visible: true,
          },
          {
            id: testimonialsId,
            kind: 'testimonials',
            heading: 'What Our Customers Say',
            layout: 'carousel',
            items: [
              {
                id: testimonial1Id,
                quote: 'Amazing quality and service!',
                authorName: 'Jane Doe',
                authorRole: 'Customer',
              },
              {
                id: testimonial2Id,
                quote: "Best purchase I've made this year.",
                authorName: 'John Smith',
                authorRole: 'Customer',
              },
            ],
            visible: true,
          },
          {
            id: ctaId,
            kind: 'callToAction',
            heading: 'Join Our Community',
            body: 'Be part of something special',
            primaryButton: {
              label: 'Get Started',
              href: '/products',
            },
            align: 'center',
            visible: true,
          },
        ],
      },
    ],
  };
}

