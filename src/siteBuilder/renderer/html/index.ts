// src/siteBuilder/renderer/html/index.ts
// HTML renderer for SiteConfig (server-side rendering)

import type { SiteConfig, PageConfig, SectionConfig } from '../../schema.zod';
import { renderSection } from './sections';
import { renderHeader } from './header';
import { renderFooter } from './footer';
import { escapeHtml } from './utils';

/**
 * Render a full HTML page from SiteConfig and PageConfig
 */
export function renderPage(
  config: SiteConfig,
  page: PageConfig,
  context?: { siteId?: string; tenantId?: string; baseUrl?: string }
): string {
  const sectionsHtml = page.sections
    .filter((section) => section.visible !== false)
    .map((section) => renderSection(section, config, context))
    .join('\n');

  const headerHtml = renderHeader(config.header, config);
  const footerHtml = renderFooter(config.footer, config);

  // Basic HTML structure
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${page.seo?.title || page.title}</title>
  ${page.seo?.metaDescription ? `<meta name="description" content="${escapeHtml(page.seo.metaDescription)}">` : ''}
  ${page.seo?.noIndex ? '<meta name="robots" content="noindex">' : ''}
  <style>
    ${getBaseStyles(config)}
  </style>
  ${contextScript}
</head>
<body>
  ${headerHtml}
  <main>
    ${sectionsHtml}
  </main>
  ${footerHtml}
</body>
</html>`;
}

/**
 * Render a single section
 */
export function renderSectionHtml(
  section: SectionConfig,
  config: SiteConfig,
  context?: { siteId?: string; tenantId?: string; baseUrl?: string }
): string {
  return renderSection(section, config, context);
}

/**
 * Get base CSS styles based on SiteConfig theme
 */
function getBaseStyles(config: SiteConfig): string {
  const colors = config.colors || {};
  return `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: ${getFontFamily(config.typography?.bodyFont || 'sans')};
      color: ${colors.foreground || '#000000'};
      background-color: ${colors.background || '#ffffff'};
    }
    h1, h2, h3, h4, h5, h6 {
      font-family: ${getFontFamily(config.typography?.headingFont || 'sans')};
    }
  `;
}

function getFontFamily(font: string): string {
  const fontMap: Record<string, string> = {
    system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, serif',
    sans: 'system-ui, sans-serif',
    display: 'Impact, sans-serif',
  };
  return fontMap[font] || font;
}


