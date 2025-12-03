// src/siteBuilder/renderer/html/sections.ts
// HTML rendering for individual section types

import type { SectionConfig, SiteConfig } from '../../schema.zod';
import { renderSectionStyle } from './styles';
import { sanitizeHtml } from './sanitize';
import { getImageUrl, escapeHtml } from './utils';

/**
 * Render any section type to HTML
 */
export function renderSection(
  section: SectionConfig,
  config: SiteConfig,
  context?: { siteId?: string; tenantId?: string; baseUrl?: string }
): string {
  if (section.visible === false) {
    return '';
  }

  const styleAttrs = renderSectionStyle(section.style, config);
  const anchorAttr = section.anchorId ? `id="${section.anchorId}"` : '';

  let content = '';

  switch (section.kind) {
    case 'hero':
      content = renderHero(section, config, context);
      break;
    case 'showcase':
      content = renderShowcase(section, config, context);
      break;
    case 'productListing':
      content = renderProductListing(section, config, context);
      break;
    case 'categoryNav':
      content = renderCategoryNav(section, config, context);
      break;
    case 'featureList':
      content = renderFeatureList(section, config);
      break;
    case 'imageGallery':
      content = renderImageGallery(section, config, context);
      break;
    case 'testimonials':
      content = renderTestimonials(section, config, context);
      break;
    case 'richText':
      content = renderRichText(section, config);
      break;
    case 'callToAction':
      content = renderCallToAction(section, config);
      break;
    case 'newsletterSignup':
      content = renderNewsletterSignup(section, config);
      break;
    case 'contactForm':
      content = renderContactForm(section, config);
      break;
    case 'customHtml':
      content = renderCustomHtml(section, config);
      break;
    case 'row':
      content = renderRow(section, config);
      break;
    case 'column':
      content = renderColumn(section, config);
      break;
    case 'sidebarLayout':
      content = renderSidebarLayout(section, config);
      break;
    case 'sectionGroup':
      content = renderSectionGroup(section, config);
      break;
    default:
      content = `<!-- Unknown section type: ${(section as any).kind} -->`;
  }

  return `<section ${anchorAttr} ${styleAttrs}>
  ${content}
</section>`;
}

// Placeholder implementations - these should be fully implemented
function renderHero(section: any, config: SiteConfig, context?: { siteId?: string; tenantId?: string; baseUrl?: string }): string {
  const imageUrl = section.imageId ? getImageUrl(section.imageId, context?.baseUrl) : '';
  return `
    <div class="hero hero-${section.variant || 'centered'}">
      ${imageUrl ? `<img src="${imageUrl}" alt="${escapeHtml(section.heading)}" class="hero-image" />` : ''}
      <div class="hero-content">
        ${section.eyebrow ? `<p class="eyebrow">${escapeHtml(section.eyebrow)}</p>` : ''}
        <h1>${escapeHtml(section.heading)}</h1>
        ${section.subheading ? `<p class="subheading">${escapeHtml(section.subheading)}</p>` : ''}
        <div class="hero-buttons">
          ${section.primaryButton ? `<a href="${section.primaryButton.href}" class="btn-primary">${escapeHtml(section.primaryButton.label)}</a>` : ''}
          ${section.secondaryButton ? `<a href="${section.secondaryButton.href}" class="btn-secondary">${escapeHtml(section.secondaryButton.label)}</a>` : ''}
        </div>
      </div>
    </div>
  `;
}

function renderShowcase(section: any, config: SiteConfig): string {
  return `<div class="showcase">
    <h2>${escapeHtml(section.title)}</h2>
    ${section.subtitle ? `<p>${escapeHtml(section.subtitle)}</p>` : ''}
    <!-- Showcase products would be rendered here -->
  </div>`;
}

function renderProductListing(section: any, config: SiteConfig, context?: { siteId?: string; tenantId?: string; baseUrl?: string }): string {
  const sourceJson = escapeHtml(JSON.stringify(section.source));
  const viewMode = section.viewMode || 'grid';
  const columns = typeof section.columns === 'object' 
    ? section.columns.desktop || section.columns.tablet || section.columns.mobile || 3
    : section.columns || 3;
  
  return `<div class="product-listing" data-section-id="${section.id}">
    ${section.title ? `<h2>${escapeHtml(section.title)}</h2>` : ''}
    ${section.subtitle ? `<p>${escapeHtml(section.subtitle)}</p>` : ''}
    <div class="products-container" data-source='${sourceJson}' data-view-mode="${viewMode}" data-columns="${columns}">
      <div class="products-loading">Loading products...</div>
    </div>
    <script>
      (function() {
        const container = document.querySelector('[data-section-id="${section.id}"] .products-container');
        if (!container) return;
        
        const source = ${JSON.stringify(section.source)};
        const viewMode = '${viewMode}';
        const columns = ${columns};
        
        // Build API URL
        const ctx = window.SITE_CONTEXT || {};
        if (!ctx.tenantId || !ctx.siteId) {
          container.innerHTML = '<div class="products-error">Site configuration error: missing tenant or site ID</div>';
          return;
        }
        let apiUrl = '/api/products?';
        apiUrl += 'tenantId=' + encodeURIComponent(ctx.tenantId) + '&';
        apiUrl += 'siteId=' + encodeURIComponent(ctx.siteId) + '&';
        if (source.mode === 'category' && source.categoryId) {
          apiUrl += 'categoryId=' + encodeURIComponent(source.categoryId) + '&';
        }
        if (source.mode === 'manual' && source.productIds) {
          // For manual, we'll fetch all and filter client-side
          apiUrl += 'limit=1000&';
        }
        
        fetch(apiUrl)
          .then(r => r.json())
          .then(data => {
            const products = data.products || [];
            let html = '<div class="products-grid products-' + viewMode + '">';
            
            products.forEach(product => {
              const price = (product.priceAmountCents / 100).toFixed(2);
              html += '<div class="product-card">';
              html += '<h3>' + escapeHtml(product.title) + '</h3>';
              html += '<p class="price">$' + price + '</p>';
              html += '<a href="/products/' + product.id + '">View</a>';
              html += '</div>';
            });
            
            html += '</div>';
            container.innerHTML = html;
          })
          .catch(err => {
            container.innerHTML = '<div class="products-error">Error loading products</div>';
            console.error('Product loading error:', err);
          });
      })();
    </script>
  </div>`;
}

function renderCategoryNav(section: any, config: SiteConfig, context?: { siteId?: string; tenantId?: string; baseUrl?: string }): string {
  const sourceJson = escapeHtml(JSON.stringify(section.source));
  const orientation = typeof section.orientation === 'string' 
    ? section.orientation 
    : section.orientation?.desktop || section.orientation?.tablet || section.orientation?.mobile || 'vertical';
  
  return `<nav class="category-nav category-nav-${orientation}" data-section-id="${section.id}">
    ${section.title ? `<h3>${escapeHtml(section.title)}</h3>` : ''}
    <div class="categories-container" data-source='${sourceJson}'>
      <div class="categories-loading">Loading categories...</div>
    </div>
    <script>
      (function() {
        const container = document.querySelector('[data-section-id="${section.id}"] .categories-container');
        if (!container) return;
        
        const source = ${JSON.stringify(section.source)};
        
        // Build API URL
        const ctx = window.SITE_CONTEXT || {};
        if (!ctx.siteId) {
          container.innerHTML = '<div class="categories-error">Site configuration error: missing site ID</div>';
          return;
        }
        let apiUrl = '/api/categories?';
        apiUrl += 'siteId=' + encodeURIComponent(ctx.siteId) + '&';
        if (source.mode === 'childrenOf' && source.parentCategoryId) {
          // Would need to filter client-side or add API support
        }
        
        fetch(apiUrl)
          .then(r => r.json())
          .then(data => {
            const categories = data.categories || [];
            let html = '<ul class="category-list">';
            
            categories.forEach(category => {
              html += '<li><a href="/categories/' + category.id + '">' + escapeHtml(category.name) + '</a></li>';
            });
            
            html += '</ul>';
            container.innerHTML = html;
          })
          .catch(err => {
            container.innerHTML = '<div class="categories-error">Error loading categories</div>';
            console.error('Category loading error:', err);
          });
      })();
    </script>
  </nav>`;
}

function renderFeatureList(section: any, config: SiteConfig): string {
  const featuresHtml = section.features.map((feature: any) => `
    <div class="feature-item">
      ${feature.icon ? `<span class="icon">${feature.icon}</span>` : ''}
      <h3>${escapeHtml(feature.title)}</h3>
      ${feature.body ? `<p>${escapeHtml(feature.body)}</p>` : ''}
    </div>
  `).join('');
  
  return `<div class="feature-list">
    ${section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : ''}
    ${section.subheading ? `<p>${escapeHtml(section.subheading)}</p>` : ''}
    <div class="features-grid">
      ${featuresHtml}
    </div>
  </div>`;
}

function renderImageGallery(section: any, config: SiteConfig, context?: { siteId?: string; tenantId?: string; baseUrl?: string }): string {
  const imagesHtml = section.imageIds.map((imageId: string) => {
    const imageUrl = getImageUrl(imageId, context?.baseUrl);
    return `<div class="gallery-item"><img src="${imageUrl}" alt="" /></div>`;
  }).join('');
  
  return `<div class="image-gallery image-gallery-${section.layout || 'grid'}">
    ${section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : ''}
    ${section.subheading ? `<p>${escapeHtml(section.subheading)}</p>` : ''}
    <div class="gallery-grid">
      ${imagesHtml}
    </div>
  </div>`;
}

function renderTestimonials(section: any, config: SiteConfig, context?: { siteId?: string; tenantId?: string; baseUrl?: string }): string {
  const itemsHtml = section.items.map((item: any) => {
    const avatarUrl = item.avatarImageId ? getImageUrl(item.avatarImageId, context?.baseUrl) : '';
    return `
    <div class="testimonial-item">
      ${avatarUrl ? `<img src="${avatarUrl}" alt="${escapeHtml(item.authorName)}" class="testimonial-avatar" />` : ''}
      <blockquote>${escapeHtml(item.quote)}</blockquote>
      <cite>
        <strong>${escapeHtml(item.authorName)}</strong>
        ${item.authorRole ? `, ${escapeHtml(item.authorRole)}` : ''}
      </cite>
    </div>
  `;
  }).join('');
  
  return `<div class="testimonials testimonials-${section.layout || 'grid'}">
    ${section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : ''}
    ${section.subheading ? `<p>${escapeHtml(section.subheading)}</p>` : ''}
    <div class="testimonials-grid">
      ${itemsHtml}
    </div>
  </div>`;
}

function renderRichText(section: any, config: SiteConfig): string {
  return `<div class="rich-text">
    ${section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : ''}
    <div class="content">
      ${section.format === 'html' ? section.body : escapeHtml(section.body)}
    </div>
  </div>`;
}

function renderCallToAction(section: any, config: SiteConfig): string {
  return `<div class="cta">
    <h2>${escapeHtml(section.heading)}</h2>
    ${section.body ? `<p>${escapeHtml(section.body)}</p>` : ''}
    <a href="${section.primaryButton.href}" class="btn-primary">${escapeHtml(section.primaryButton.label)}</a>
    ${section.secondaryButton ? `<a href="${section.secondaryButton.href}" class="btn-secondary">${escapeHtml(section.secondaryButton.label)}</a>` : ''}
  </div>`;
}

function renderNewsletterSignup(section: any, config: SiteConfig): string {
  return `<div class="newsletter-signup">
    <h2>${escapeHtml(section.heading)}</h2>
    ${section.body ? `<p>${escapeHtml(section.body)}</p>` : ''}
    <form>
      <input type="email" placeholder="${section.placeholderEmail || 'Enter your email'}" />
      <button type="submit">${section.submitLabel || 'Subscribe'}</button>
    </form>
  </div>`;
}

function renderContactForm(section: any, config: SiteConfig): string {
  const fieldsHtml = section.fields.map((field: any) => {
    let fieldHtml = '';
    switch (field.type) {
      case 'textarea':
        fieldHtml = `<textarea name="${field.name}" ${field.required ? 'required' : ''}>${escapeHtml(field.label)}</textarea>`;
        break;
      case 'select':
        const optionsHtml = (field.options || []).map((opt: string) => `<option value="${escapeHtml(opt)}">${escapeHtml(opt)}</option>`).join('');
        fieldHtml = `<select name="${field.name}" ${field.required ? 'required' : ''}>${optionsHtml}</select>`;
        break;
      case 'checkbox':
        fieldHtml = `<input type="checkbox" name="${field.name}" ${field.required ? 'required' : ''} />`;
        break;
      default:
        fieldHtml = `<input type="${field.type}" name="${field.name}" placeholder="${escapeHtml(field.label)}" ${field.required ? 'required' : ''} />`;
    }
    return `<div class="form-field">
      <label>${escapeHtml(field.label)}</label>
      ${fieldHtml}
    </div>`;
  }).join('');
  
  return `<div class="contact-form">
    <h2>${escapeHtml(section.heading)}</h2>
    ${section.body ? `<p>${escapeHtml(section.body)}</p>` : ''}
    <form>
      ${fieldsHtml}
      <button type="submit">${section.submitLabel || 'Submit'}</button>
    </form>
  </div>`;
}

function renderCustomHtml(section: any, config: SiteConfig): string {
  // Sanitize HTML to prevent XSS attacks
  return sanitizeHtml(section.html);
}

function renderRow(section: any, config: SiteConfig, context?: { siteId?: string; tenantId?: string; baseUrl?: string }): string {
  const childrenHtml = section.children
    .filter((child: SectionConfig) => child.visible !== false)
    .map((child: SectionConfig) => renderSection(child, config, context))
    .join('');
  
  return `<div class="row-layout">
    ${childrenHtml}
  </div>`;
}

function renderColumn(section: any, config: SiteConfig, context?: { siteId?: string; tenantId?: string; baseUrl?: string }): string {
  const childrenHtml = section.children
    .filter((child: SectionConfig) => child.visible !== false)
    .map((child: SectionConfig) => renderSection(child, config, context))
    .join('');
  
  return `<div class="column-layout">
    ${childrenHtml}
  </div>`;
}

function renderSidebarLayout(section: any, config: SiteConfig, context?: { siteId?: string; tenantId?: string; baseUrl?: string }): string {
  const sidebarHtml = renderSection(section.sidebar, config, context);
  const mainHtml = renderSection(section.main, config, context);
  const position = section.sidebarPosition === 'right' ? 'right' : 'left';
  
  return `<div class="sidebar-layout sidebar-${position}">
    <aside class="sidebar">${sidebarHtml}</aside>
    <main class="main-content">${mainHtml}</main>
  </div>`;
}

function renderSectionGroup(section: any, config: SiteConfig, context?: { siteId?: string; tenantId?: string; baseUrl?: string }): string {
  const sectionsHtml = section.sections
    .filter((s: SectionConfig) => s.visible !== false)
    .map((s: SectionConfig) => renderSection(s, config, context))
    .join('');
  
  return `<div class="section-group">
    ${section.label ? `<h2>${escapeHtml(section.label)}</h2>` : ''}
    ${sectionsHtml}
  </div>`;
}


