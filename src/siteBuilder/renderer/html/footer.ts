// src/siteBuilder/renderer/html/footer.ts
// Footer rendering

import type { FooterConfig, SiteConfig } from '../../schema.zod';

export function renderFooter(footer: FooterConfig, config: SiteConfig): string {
  const columnsHtml = footer.columns.map(col => `
    <div class="footer-column">
      ${col.title ? `<h3>${escapeHtml(col.title)}</h3>` : ''}
      <ul>
        ${col.links.map(link => `
          <li>
            <a href="${link.href}" ${link.newTab ? 'target="_blank" rel="noopener noreferrer"' : ''}>
              ${escapeHtml(link.label)}
            </a>
          </li>
        `).join('')}
      </ul>
    </div>
  `).join('');

  const socialLinksHtml = footer.socialLinks ? footer.socialLinks.map(link => `
    <a href="${link.href}" target="_blank" rel="noopener noreferrer" class="social-link">
      ${escapeHtml(link.platform)}
    </a>
  `).join('') : '';

  const newsletterHtml = footer.showNewsletterSignup ? `
    <div class="newsletter">
      ${footer.newsletterHeading ? `<h3>${escapeHtml(footer.newsletterHeading)}</h3>` : ''}
      ${footer.newsletterDescription ? `<p>${escapeHtml(footer.newsletterDescription)}</p>` : ''}
      <form>
        <input type="email" placeholder="Enter your email" />
        <button type="submit">Subscribe</button>
      </form>
    </div>
  ` : '';

  return `<footer class="footer footer-${footer.variant}">
    <div class="footer-content">
      ${columnsHtml}
      ${newsletterHtml}
    </div>
    ${socialLinksHtml ? `<div class="social-links">${socialLinksHtml}</div>` : ''}
    ${footer.legalText ? `<div class="legal">${escapeHtml(footer.legalText)}</div>` : ''}
  </footer>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

