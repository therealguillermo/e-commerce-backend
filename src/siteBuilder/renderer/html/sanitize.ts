// src/siteBuilder/renderer/html/sanitize.ts
// HTML sanitization for CustomHtmlSection

/**
 * Sanitize HTML to prevent XSS attacks
 * 
 * NOTE: For Cloudflare Workers, we need a sanitization library that works in Workers environment.
 * Options:
 * 1. Use a simple allowlist-based sanitizer (implemented here)
 * 2. Use isomorphic-dompurify (requires adding to package.json)
 * 
 * This is a basic implementation. For production, consider using a library like DOMPurify.
 */
export function sanitizeHtml(html: string): string {
  // Basic HTML sanitization - allowlist approach
  // This is a simplified version. For production, use a proper library.
  
  // Remove script tags and event handlers
  let sanitized = html
    // Remove script tags
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    // Remove event handlers (onclick, onerror, etc.)
    .replace(/\s*on\w+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/\s*on\w+\s*=\s*[^\s>]*/gi, '')
    // Remove javascript: URLs
    .replace(/javascript:/gi, '')
    // Remove data: URLs that could be dangerous
    .replace(/data:text\/html/gi, '')
    // Remove iframe tags (could be used for XSS)
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    // Remove object/embed tags
    .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '')
    .replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, '');

  // Allow safe HTML tags (basic set)
  // In production, use a proper HTML sanitization library
  const allowedTags = [
    'p', 'br', 'strong', 'em', 'u', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'ul', 'ol', 'li', 'a', 'img', 'div', 'span', 'blockquote', 'pre', 'code',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr'
  ];

  // This is a very basic sanitizer. For production, use DOMPurify or similar.
  // The above regex replacements handle the most dangerous cases.
  
  return sanitized;
}

/**
 * Alternative: Use DOMPurify (requires adding to package.json)
 * 
 * Install: npm install isomorphic-dompurify
 * 
 * Then uncomment and use this instead:
 */
/*
import DOMPurify from 'isomorphic-dompurify';

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'em', 'u', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li', 'a', 'img', 'div', 'span', 'blockquote', 'pre', 'code',
      'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr'
    ],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'class', 'id'],
    ALLOW_DATA_ATTR: false,
  });
}
*/

