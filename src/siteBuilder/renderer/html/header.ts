// src/siteBuilder/renderer/html/header.ts
// Header rendering

import type { HeaderConfig, SiteConfig } from '../../schema.zod';

export function renderHeader(header: HeaderConfig, config: SiteConfig): string {
  const navLinksHtml = header.navLinks.map(link => `
    <a href="${link.href}" ${link.newTab ? 'target="_blank" rel="noopener noreferrer"' : ''}>
      ${escapeHtml(link.label)}
    </a>
  `).join('');

  const logoHtml = header.logoImageId 
    ? `<a href="${header.logoHref || '/'}"><img src="/api/images/${header.logoImageId}" alt="Logo" /></a>`
    : '';

  const announcementBarHtml = header.announcementBar ? `
    <div class="announcement-bar">
      ${header.announcementBar.href 
        ? `<a href="${header.announcementBar.href}">${escapeHtml(header.announcementBar.text)}</a>`
        : `<span>${escapeHtml(header.announcementBar.text)}</span>`
      }
      ${header.announcementBar.dismissible ? '<button class="dismiss">×</button>' : ''}
    </div>
  ` : '';

  return `<header class="header header-${header.variant}" ${header.sticky ? 'data-sticky="true"' : ''}>
    ${announcementBarHtml}
    <div class="header-content">
      ${logoHtml}
      <nav class="nav-links">
        ${navLinksHtml}
      </nav>
      ${header.showSearch ? '<div class="search">🔍</div>' : ''}
      ${header.showCart ? '<div class="cart">🛒</div>' : ''}
      ${header.showAuthLinks ? '<div class="auth-links"><a href="/login">Login</a></div>' : ''}
    </div>
  </header>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

