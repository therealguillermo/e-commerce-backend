// src/siteBuilder/renderer/html/utils.ts
// Utility functions for HTML rendering

/**
 * Resolve image URL from imageId
 * Images are served at /api/images/raw/{imageId}
 */
export function getImageUrl(imageId: string | null | undefined, baseUrl: string = ''): string {
  if (!imageId) return '';
  return `${baseUrl}/api/images/raw/${imageId}`;
}

/**
 * Escape HTML to prevent XSS
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Get responsive CSS value
 * Returns CSS media queries for responsive values
 */
export function getResponsiveCSS(
  property: string,
  value: any,
  breakpoints: { mobile: string; tablet: string; desktop: string } = {
    mobile: '0px',
    tablet: '768px',
    desktop: '1024px',
  }
): string {
  if (!value) return '';

  if (typeof value === 'object' && ('mobile' in value || 'tablet' in value || 'desktop' in value)) {
    const mobile = value.mobile ?? value.tablet ?? value.desktop;
    const tablet = value.tablet ?? value.desktop ?? mobile;
    const desktop = value.desktop ?? tablet ?? mobile;

    return `
      ${property}: ${mobile};
      @media (min-width: ${breakpoints.tablet}) {
        ${property}: ${tablet};
      }
      @media (min-width: ${breakpoints.desktop}) {
        ${property}: ${desktop};
      }
    `;
  }

  return `${property}: ${value};`;
}

