// src/siteBuilder/renderer/html/styles.ts
// Style rendering utilities

import type { SectionStyle, SectionBackground, SiteConfig } from '../../schema.zod';

/**
 * Render section style attributes as HTML style string
 */
export function renderSectionStyle(style: SectionStyle | undefined, config: SiteConfig): string {
  if (!style) return '';

  const styles: string[] = [];

  // Width
  if (style.width) {
    // Width tokens map to CSS classes or max-width values
    // This is simplified - in production, you'd have a proper mapping
    if (style.width === 'narrow') {
      styles.push('max-width: 768px; margin: 0 auto;');
    } else if (style.width === 'wide') {
      styles.push('max-width: 1200px; margin: 0 auto;');
    }
  }

  // Background
  if (style.background) {
    const bg = renderBackground(style.background, config);
    if (bg) styles.push(`background: ${bg};`);
  }

  // Padding (simplified - responsive would need media queries)
  if (style.padding) {
    const padding = typeof style.padding === 'string' 
      ? style.padding 
      : style.padding.desktop || style.padding.tablet || style.padding.mobile || 'md';
    const paddingValue = getSpacingValue(padding);
    if (paddingValue) styles.push(`padding: ${paddingValue};`);
  }

  // Margin
  if (style.margin) {
    const margin = typeof style.margin === 'string'
      ? style.margin
      : style.margin.desktop || style.margin.tablet || style.margin.mobile || 'md';
    const marginValue = getSpacingValue(margin);
    if (marginValue) styles.push(`margin: ${marginValue};`);
  }

  // Border radius
  if (style.borderRadius) {
    const radius = getRadiusValue(style.borderRadius);
    if (radius) styles.push(`border-radius: ${radius};`);
  }

  // Shadow
  if (style.shadow && style.shadow !== 'none') {
    const shadow = getShadowValue(style.shadow);
    if (shadow) styles.push(`box-shadow: ${shadow};`);
  }

  return styles.length > 0 ? `style="${styles.join(' ')}"` : '';
}

function renderBackground(background: SectionBackground, config: SiteConfig): string {
  switch (background.type) {
    case 'none':
      return 'transparent';
    case 'color':
      // Map color token to actual color
      return getColorValue(background.color, config);
    case 'gradient':
      // Gradient tokens would map to CSS gradients
      return `linear-gradient(135deg, #667eea 0%, #764ba2 100%)`; // Placeholder
    case 'image':
      // Image URLs would be resolved from imageId
      return `url('/api/images/${background.imageId}')`; // Placeholder
    default:
      return '';
  }
}

function getColorValue(token: string, config: SiteConfig): string {
  // Map color tokens to actual colors
  const colorMap: Record<string, string> = {
    'bg.default': config.colors?.background || '#ffffff',
    'bg.muted': '#f5f5f5',
    'bg.emphasis': '#000000',
    'fg.default': config.colors?.foreground || '#000000',
    'fg.muted': '#666666',
    'fg.emphasis': '#000000',
    'accent.primary': config.colors?.accent || '#0070f3',
    'accent.secondary': config.colors?.secondary || '#666666',
    'accent.success': '#10b981',
    'accent.warning': '#f59e0b',
    'accent.danger': '#ef4444',
  };
  return colorMap[token] || token; // Fallback to token if not found
}

function getSpacingValue(token: string): string {
  const spacingMap: Record<string, string> = {
    none: '0',
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    '2xl': '3rem',
  };
  return spacingMap[token] || '1rem';
}

function getRadiusValue(token: string): string {
  const radiusMap: Record<string, string> = {
    none: '0',
    sm: '0.25rem',
    md: '0.5rem',
    lg: '1rem',
    xl: '1.5rem',
    full: '9999px',
  };
  return radiusMap[token] || '0';
}

function getShadowValue(token: string): string {
  const shadowMap: Record<string, string> = {
    sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
    md: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
    lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
  };
  return shadowMap[token] || '';
}

