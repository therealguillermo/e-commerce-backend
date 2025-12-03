// src/siteBuilder/services/ai.ts
// AI service for generating SiteConfig from user prompts

import type { SiteConfig } from '../schema.zod';
import { siteConfigSchema } from '../schema.zod';
import { ZodError } from 'zod';

export interface AIContext {
  currentConfig: SiteConfig;
  userPrompt: string;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
  siteMetadata?: {
    siteId: string;
    tenantId: string;
    productCount?: number;
    categoryCount?: number;
  };
}

export interface AIResponse {
  config: SiteConfig;
  message: string;
  reasoning?: string;
}

/**
 * Generate SiteConfig from user prompt using OpenAI with retry logic
 * 
 * PLACEHOLDER: You need to set OPENAI_API_KEY in your environment variables
 * or wrangler.toml secrets
 */
export async function generateSiteConfig(
  context: AIContext,
  env: any,
  retryCount = 0,
  maxRetries = 2
): Promise<AIResponse> {
  const apiKey = env.OPENAI_API_KEY;
  
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY not configured. Please set it in your environment variables or wrangler secrets.');
  }
  
  // Debug: Log API key prefix for troubleshooting (without exposing full key)
  console.log('[OpenAI] API key configured:', apiKey ? `${apiKey.substring(0, 7)}...` : 'missing');

  // Build system prompt with enhanced schema documentation
  const systemPrompt = buildEnhancedSystemPrompt();

  // Build user prompt with current config and user request
  const userPrompt = buildUserPrompt(context, retryCount > 0);

  // Call OpenAI API
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o', // Using GPT-4o for better structured output
        messages: [
          { role: 'system', content: systemPrompt },
          ...(context.conversationHistory || []),
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' }, // Force JSON output
        temperature: 0.4, // Lower temperature for more deterministic output
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[OpenAI] API error ${response.status}:`, errorText);
      
      // Try to parse error JSON for better error messages
      let errorMessage = `OpenAI API error: ${response.status}`;
      try {
        const errorJson = JSON.parse(errorText);
        if (errorJson.error?.message) {
          errorMessage = `OpenAI API error: ${response.status} ${errorJson.error.message}`;
        } else {
          errorMessage = `OpenAI API error: ${response.status} ${errorText}`;
        }
      } catch {
        errorMessage = `OpenAI API error: ${response.status} ${errorText}`;
      }
      
      throw new Error(errorMessage);
    }

    const data = await response.json();
    const assistantMessage = data.choices[0]?.message?.content;

    if (!assistantMessage) {
      throw new Error('No response from OpenAI');
    }

    // Parse JSON response
    let parsedResponse: any;
    try {
      parsedResponse = JSON.parse(assistantMessage);
    } catch (parseError) {
      // Try to extract JSON from markdown code blocks
      const jsonMatch = assistantMessage.match(/```json\n([\s\S]*?)\n```/) || 
                       assistantMessage.match(/```\n([\s\S]*?)\n```/);
      if (jsonMatch) {
        parsedResponse = JSON.parse(jsonMatch[1]);
      } else {
        throw new Error('Failed to parse AI response as JSON');
      }
    }

    // Extract SiteConfig from response
    // The AI might return { config: SiteConfig, message: string } or just SiteConfig
    let config: SiteConfig;
    let message = 'Site configuration updated successfully';
    let reasoning: string | undefined;

    if (parsedResponse.config) {
      config = parsedResponse.config;
      message = parsedResponse.message || message;
      reasoning = parsedResponse.reasoning;
    } else if (parsedResponse.version !== undefined) {
      // Assume it's a SiteConfig directly
      config = parsedResponse;
    } else {
      throw new Error('Invalid response format from AI');
    }

    // Validate the config using safeParse for better error handling
    const validationResult = siteConfigSchema.safeParse(config);

    if (!validationResult.success) {
      // Retry logic for validation errors
      if (retryCount < maxRetries) {
        console.log(`Validation failed, retrying (attempt ${retryCount + 1}/${maxRetries})...`);
        console.error('Validation errors:', validationResult.error.errors);
        
        // Create enhanced context with validation errors
        const enhancedContext: AIContext = {
          ...context,
          userPrompt: `${context.userPrompt}

VALIDATION ERRORS FOUND:
The previous response had the following validation errors. Please fix them:
${JSON.stringify(validationResult.error.errors, null, 2)}

CRITICAL: Ensure all required fields are present, all UUIDs are valid UUID v4 format, and all enum values match exactly. Return the complete corrected SiteConfig.`,
        };

        // Retry with enhanced prompt
        return generateSiteConfig(enhancedContext, env, retryCount + 1, maxRetries);
      }

      // Max retries reached, throw error with details
      throw new Error(`SiteConfig validation failed after ${maxRetries} retries: ${validationResult.error.message}`);
    }

    return {
      config: validationResult.data,
      message,
      reasoning,
    };
  } catch (error: any) {
    console.error('Error calling OpenAI:', error);

    // If it's already a retry error or non-Zod error, throw it
    if (error.message?.includes('validation failed') || !(error instanceof ZodError)) {
      throw new Error(`AI generation failed: ${error.message}`);
    }

    // This shouldn't happen with safeParse, but handle it just in case
    if (error instanceof ZodError && retryCount < maxRetries) {
      console.log(`ZodError caught, retrying (attempt ${retryCount + 1}/${maxRetries})...`);
      
      const enhancedContext: AIContext = {
        ...context,
        userPrompt: `${context.userPrompt}

VALIDATION ERRORS FOUND:
The previous response had the following validation errors. Please fix them:
${JSON.stringify(error.errors, null, 2)}

CRITICAL: Ensure all required fields are present, all UUIDs are valid UUID v4 format, and all enum values match exactly. Return the complete corrected SiteConfig.`,
      };

      return generateSiteConfig(enhancedContext, env, retryCount + 1, maxRetries);
    }

    throw new Error(`AI generation failed: ${error.message}`);
  }
}

/**
 * Build enhanced system prompt with full schema documentation and examples
 */
function buildEnhancedSystemPrompt(): string {
  return `You are an expert website builder assistant. Your job is to help users create and modify website configurations.

You work with a SiteConfig JSON schema. Your responses MUST be valid JSON matching this exact schema.

═══════════════════════════════════════════════════════════════
SITE CONFIG SCHEMA (REQUIRED FIELDS MARKED WITH *)
═══════════════════════════════════════════════════════════════

{
  "version": 1,  // *REQUIRED* - Always exactly 1 (number, not string)
  "theme": "light" | "dark" | "minimal" | "bold",  // *REQUIRED* - Must be one of these exact strings
  "colors": {  // OPTIONAL
    "primary": "string (hex color like #000000)",
    "secondary": "string",
    "accent": "string",
    "background": "string",
    "foreground": "string"
  },
  "typography": {  // OPTIONAL
    "headingFont": "system" | "serif" | "sans" | "display" | string,
    "bodyFont": "system" | "serif" | "sans" | "display" | string,
    "baseFontSize": "sm" | "md" | "lg"
  },
  "header": {  // *REQUIRED*
    "variant": "simple" | "centeredLogo" | "splitNav" | "megaNav",  // *REQUIRED*
    "logoImageId": "UUID | null",  // OPTIONAL - Valid UUID or null
    "logoHref": "string",  // OPTIONAL
    "navLinks": [  // *REQUIRED* - Array (can be empty [])
      {
        "id": "UUID",  // *REQUIRED* - Valid UUID v4 format
        "label": "string",  // *REQUIRED*
        "href": "string",  // *REQUIRED*
        "newTab": boolean  // OPTIONAL
      }
    ],
    "showSearch": boolean,  // OPTIONAL
    "showCart": boolean,  // OPTIONAL
    "showAuthLinks": boolean,  // OPTIONAL
    "sticky": boolean,  // OPTIONAL
    "transparentOnTop": boolean,  // OPTIONAL
    "height": "sm" | "md" | "lg" | { mobile?: "sm" | "md" | "lg", tablet?: "sm" | "md" | "lg", desktop?: "sm" | "md" | "lg" },  // OPTIONAL
    "announcementBar": {  // OPTIONAL - Can be null
      "id": "UUID",
      "text": "string",
      "href": "string",
      "dismissible": boolean,
      "backgroundColor": "string",
      "textColor": "string"
    } | null
  },
  "footer": {  // *REQUIRED*
    "variant": "simple" | "multiColumn" | "compact",  // *REQUIRED*
    "columns": [  // *REQUIRED* - Array (can be empty [])
      {
        "id": "UUID",  // *REQUIRED*
        "title": "string",  // OPTIONAL
        "links": [  // *REQUIRED* - Array of NavLink objects
          {
            "id": "UUID",
            "label": "string",
            "href": "string",
            "newTab": boolean
          }
        ]
      }
    ],
    "showNewsletterSignup": boolean,  // OPTIONAL
    "newsletterHeading": "string",  // OPTIONAL
    "newsletterDescription": "string",  // OPTIONAL
    "socialLinks": [  // OPTIONAL
      {
        "id": "UUID",
        "platform": "twitter" | "facebook" | "instagram" | "tiktok" | "youtube" | "github" | "linkedin" | string,
        "href": "string"
      }
    ],
    "legalText": "string"  // OPTIONAL
  },
  "pages": [  // *REQUIRED* - Array with at least one page
    {
      "id": "UUID",  // *REQUIRED* - Valid UUID v4
      "path": "string",  // *REQUIRED* - e.g. "/", "/shop", "/about"
      "title": "string",  // *REQUIRED*
      "seo": {  // OPTIONAL
        "title": "string",
        "metaDescription": "string",
        "noIndex": boolean
      },
      "layout": {  // OPTIONAL
        "maxWidth": "full" | "wide" | "narrow",
        "background": SectionBackground
      },
      "sections": [  // *REQUIRED* - Array of sections
        // See SECTION TYPES below
      ]
    }
  ]
}

═══════════════════════════════════════════════════════════════
SECTION TYPES (use "kind" field to discriminate)
═══════════════════════════════════════════════════════════════

All sections extend BaseSection:
{
  "id": "UUID",  // *REQUIRED* - Valid UUID v4
  "visible": boolean,  // OPTIONAL - Default true
  "style": {  // OPTIONAL
    "width": "full" | "wide" | "narrow",
    "alignment": "left" | "center" | "right" | { mobile?: "left" | "center" | "right", tablet?: ..., desktop?: ... },
    "padding": "none" | "xs" | "sm" | "md" | "lg" | "xl" | "2xl" | { mobile?: ..., tablet?: ..., desktop?: ... },
    "margin": SpacingToken | Responsive<SpacingToken>,
    "borderRadius": "none" | "sm" | "md" | "lg" | "xl" | "full",
    "shadow": "none" | "sm" | "md" | "lg",
    "background": SectionBackground
  },
  "anchorId": "string"  // OPTIONAL
}

1. HeroSection:
{
  "kind": "hero",  // *REQUIRED*
  "variant": "centered" | "split" | "imageBackground",  // OPTIONAL
  "eyebrow": "string",  // OPTIONAL
  "heading": "string",  // *REQUIRED*
  "subheading": "string",  // OPTIONAL
  "primaryButton": {  // OPTIONAL
    "label": "string",
    "href": "string"
  },
  "secondaryButton": {  // OPTIONAL
    "label": "string",
    "href": "string"
  },
  "imageId": "UUID | null",  // OPTIONAL
  "mediaAlignment": "left" | "right",  // OPTIONAL
  "align": "left" | "center" | "right" | Responsive<"left" | "center" | "right">  // OPTIONAL
}

2. ProductListingSection:
{
  "kind": "productListing",  // *REQUIRED*
  "title": "string",  // OPTIONAL
  "subtitle": "string",  // OPTIONAL
  "source": {  // *REQUIRED*
    "mode": "all" | "category" | "manual" | "search" | "tag",
    // If mode="category": "categoryId": "UUID"
    // If mode="manual": "productIds": ["UUID", ...]
    // If mode="search": "query": "string"
    // If mode="tag": "tag": "string"
  },
  "viewMode": "grid" | "list" | "carousel",  // *REQUIRED*
  "columns": 1 | 2 | 3 | 4 | Responsive<1 | 2 | 3 | 4>,  // OPTIONAL
  "cardVariant": "compact" | "detailed" | "minimal",  // OPTIONAL
  "showFilters": boolean,  // OPTIONAL
  "showSort": boolean,  // OPTIONAL
  "showPagination": boolean,  // OPTIONAL
  "itemsPerPage": number  // OPTIONAL
}

3. CategoryNavSection:
{
  "kind": "categoryNav",  // *REQUIRED*
  "title": "string",  // OPTIONAL
  "source": {  // *REQUIRED*
    "mode": "all" | "childrenOf" | "manual",
    // If mode="childrenOf": "parentCategoryId": "UUID"
    // If mode="manual": "categoryIds": ["UUID", ...]
  },
  "orientation": "horizontal" | "vertical" | Responsive<"horizontal" | "vertical">,  // *REQUIRED*
  "showIcons": boolean,  // OPTIONAL
  "showCounts": boolean,  // OPTIONAL
  "collapsibleOnMobile": boolean,  // OPTIONAL
  "styleVariant": "tabs" | "pills" | "list"  // OPTIONAL
}

4. SidebarLayoutSection:
{
  "kind": "sidebarLayout",  // *REQUIRED*
  "sidebarPosition": "left" | "right",  // *REQUIRED*
  "sidebarWidth": "sm" | "md" | "lg",  // OPTIONAL
  "gap": SpacingToken,  // OPTIONAL
  "sidebar": SectionConfig,  // *REQUIRED* - Single section
  "main": SectionConfig  // *REQUIRED* - Single section
}

5. RowSection:
{
  "kind": "row",  // *REQUIRED*
  "gap": SpacingToken,  // OPTIONAL
  "alignItems": "start" | "center" | "end" | "stretch" | Responsive<...>,  // OPTIONAL
  "justify": "start" | "center" | "end" | "space-between" | "space-around" | Responsive<...>,  // OPTIONAL
  "children": [SectionConfig, ...]  // *REQUIRED* - Array of sections
}

6. ColumnSection:
{
  "kind": "column",  // *REQUIRED*
  "gap": SpacingToken,  // OPTIONAL
  "alignItems": "start" | "center" | "end" | "stretch" | Responsive<...>,  // OPTIONAL
  "children": [SectionConfig, ...]  // *REQUIRED* - Array of sections
}

(Other section types: showcase, featureList, imageGallery, testimonials, richText, callToAction, newsletterSignup, contactForm, customHtml, sectionGroup)

═══════════════════════════════════════════════════════════════
UUID FORMAT REQUIREMENTS
═══════════════════════════════════════════════════════════════

All IDs must be valid UUID v4 format:
- Format: "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx"
- Example: "550e8400-e29b-41d4-a716-446655440000"
- Use crypto.randomUUID() or equivalent
- NEVER use placeholder strings like "uuid-1" or "test-id"

═══════════════════════════════════════════════════════════════
RESPONSIVE VALUES
═══════════════════════════════════════════════════════════════

Many properties support Responsive<T>:
- Single value: "center"
- Responsive object: { "mobile": "left", "tablet": "center", "desktop": "center" }
- If using object, you can omit breakpoints (will use desktop as fallback)

═══════════════════════════════════════════════════════════════
EXAMPLES
═══════════════════════════════════════════════════════════════

Example 1 - Simple Homepage:
{
  "config": {
    "version": 1,
    "theme": "light",
    "header": {
      "variant": "simple",
      "navLinks": [
        { "id": "550e8400-e29b-41d4-a716-446655440000", "label": "Home", "href": "/" },
        { "id": "550e8400-e29b-41d4-a716-446655440001", "label": "Shop", "href": "/shop" }
      ]
    },
    "footer": {
      "variant": "simple",
      "columns": []
    },
    "pages": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440002",
        "path": "/",
        "title": "Home",
        "sections": [
          {
            "id": "550e8400-e29b-41d4-a716-446655440003",
            "kind": "hero",
            "heading": "Welcome to Our Store",
            "visible": true
          }
        ]
      }
    ]
  },
  "message": "Created simple homepage with hero section"
}

Example 2 - Shop Page with Sidebar Layout:
{
  "config": {
    "version": 1,
    "theme": "light",
    "header": { ... },
    "footer": { ... },
    "pages": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440004",
        "path": "/shop",
        "title": "Shop",
        "sections": [
          {
            "id": "550e8400-e29b-41d4-a716-446655440005",
            "kind": "sidebarLayout",
            "sidebarPosition": "left",
            "sidebar": {
              "id": "550e8400-e29b-41d4-a716-446655440006",
              "kind": "categoryNav",
              "source": { "mode": "all" },
              "orientation": "vertical",
              "visible": true
            },
            "main": {
              "id": "550e8400-e29b-41d4-a716-446655440007",
              "kind": "productListing",
              "source": { "mode": "all" },
              "viewMode": "grid",
              "columns": 3,
              "visible": true
            },
            "visible": true
          }
        ]
      }
    ]
  },
  "message": "Created shop page with category sidebar and product grid"
}

═══════════════════════════════════════════════════════════════
FEW-SHOT EXAMPLES (Complete Valid Configurations)
═══════════════════════════════════════════════════════════════

Example A - Complete Minimal Store Homepage:
{
  "config": {
    "version": 1,
    "theme": "light",
    "colors": {
      "primary": "#000000",
      "secondary": "#666666",
      "accent": "#0070f3",
      "background": "#ffffff",
      "foreground": "#000000"
    },
    "typography": {
      "headingFont": "sans",
      "bodyFont": "sans",
      "baseFontSize": "md"
    },
    "header": {
      "variant": "simple",
      "logoImageId": null,
      "logoHref": "/",
      "navLinks": [
        {
          "id": "a1b2c3d4-e5f6-4789-a012-345678901234",
          "label": "Shop",
          "href": "/shop"
        },
        {
          "id": "b2c3d4e5-f6a7-4890-b123-456789012345",
          "label": "About",
          "href": "/about"
        }
      ],
      "showSearch": true,
      "showCart": true,
      "showAuthLinks": true,
      "sticky": true,
      "transparentOnTop": false,
      "height": "md",
      "announcementBar": null
    },
    "footer": {
      "variant": "multiColumn",
      "columns": [
        {
          "id": "c3d4e5f6-a7b8-4901-c234-567890123456",
          "title": "Shop",
          "links": [
            {
              "id": "d4e5f6a7-b8c9-4012-d345-678901234567",
              "label": "All Products",
              "href": "/shop"
            }
          ]
        },
        {
          "id": "e5f6a7b8-c9d0-4123-e456-789012345678",
          "title": "Company",
          "links": [
            {
              "id": "f6a7b8c9-d0e1-4234-f567-890123456789",
              "label": "About Us",
              "href": "/about"
            }
          ]
        }
      ],
      "showNewsletterSignup": false,
      "socialLinks": [
        {
          "id": "a7b8c9d0-e1f2-4345-a678-901234567890",
          "platform": "twitter",
          "href": "https://twitter.com"
        }
      ],
      "legalText": "© 2025 Shop Name. All rights reserved."
    },
    "pages": [
      {
        "id": "b8c9d0e1-f2a3-4456-b789-012345678901",
        "path": "/",
        "title": "Home",
        "seo": {
          "title": "Home - Shop Name",
          "metaDescription": "Welcome to our store"
        },
        "layout": {
          "maxWidth": "wide"
        },
        "sections": [
          {
            "id": "c9d0e1f2-a3b4-4567-c890-123456789012",
            "kind": "hero",
            "variant": "centered",
            "heading": "Welcome to Our Store",
            "subheading": "Discover amazing products",
            "primaryButton": {
              "label": "Shop Now",
              "href": "/shop"
            },
            "visible": true
          },
          {
            "id": "d0e1f2a3-b4c5-4678-d901-234567890123",
            "kind": "sidebarLayout",
            "sidebarPosition": "left",
            "sidebarWidth": "md",
            "visible": true,
            "sidebar": {
              "id": "e1f2a3b4-c5d6-4789-e012-345678901234",
              "kind": "categoryNav",
              "source": {
                "mode": "all"
              },
              "orientation": "vertical",
              "showIcons": false,
              "showCounts": true,
              "collapsibleOnMobile": true,
              "styleVariant": "list",
              "visible": true
            },
            "main": {
              "id": "f2a3b4c5-d6e7-4890-f123-456789012345",
              "kind": "productListing",
              "title": "Featured Products",
              "source": {
                "mode": "all"
              },
              "viewMode": "grid",
              "columns": {
                "mobile": 1,
                "tablet": 2,
                "desktop": 3
              },
              "cardVariant": "detailed",
              "showFilters": true,
              "showSort": true,
              "showPagination": true,
              "itemsPerPage": 12,
              "visible": true
            }
          },
          {
            "id": "a3b4c5d6-e7f8-4901-a234-567890123456",
            "kind": "callToAction",
            "heading": "Ready to get started?",
            "body": "Browse our full catalog of products",
            "primaryButton": {
              "label": "View All Products",
              "href": "/shop"
            },
            "align": "center",
            "visible": true
          }
        ]
      }
    ]
  },
  "message": "Created minimal store homepage with hero, category sidebar, and product listing"
}

Example B - Adding a New Section to Existing Page:
User Request: "Add a testimonials section after the hero section on the homepage"

Response:
{
  "config": {
    // ... entire existing config with all UUIDs preserved ...
    "pages": [
      {
        "id": "b8c9d0e1-f2a3-4456-b789-012345678901",  // PRESERVED
        "path": "/",
        "title": "Home",
        "sections": [
          {
            "id": "c9d0e1f2-a3b4-4567-c890-123456789012",  // PRESERVED - existing hero
            "kind": "hero",
            // ... existing hero config ...
          },
          {
            "id": "NEW-UUID-HERE-1234-5678-9012-345678901234",  // NEW section
            "kind": "testimonials",
            "title": "What Our Customers Say",
            "testimonials": [
              {
                "id": "ANOTHER-NEW-UUID-5678-9012-3456-789012345678",
                "name": "Customer Name",
                "role": "Verified Buyer",
                "content": "Great products!",
                "rating": 5,
                "imageId": null
              }
            ],
            "visible": true
          },
          // ... rest of existing sections preserved ...
        ]
      }
    ]
  },
  "message": "Added testimonials section after hero section",
  "reasoning": "Created new testimonials section with sample testimonial while preserving all existing sections and IDs"
}

═══════════════════════════════════════════════════════════════
CRITICAL RULES
═══════════════════════════════════════════════════════════════

1. **Preserve UUIDs**: When modifying existing config, preserve ALL existing UUIDs unless user explicitly wants to remove sections
2. **Incremental Changes**: Only modify what the user requests - don't rewrite everything
3. **Required Fields**: ALL required fields (*) must be present
4. **UUID Format**: All IDs must be valid UUID v4 format (use crypto.randomUUID())
5. **Enum Values**: All enum values must match exactly (case-sensitive)
6. **Response Format**: Return JSON object:
   {
     "config": { ...complete SiteConfig... },
     "message": "Brief description of changes",
     "reasoning": "Optional explanation"
   }
7. **Complete Config**: Always return the COMPLETE SiteConfig, not just changes

Always ensure your response is valid JSON that matches the SiteConfig schema exactly.`;
}

/**
 * Build user prompt with current config and request
 * Optionally summarize config to reduce token usage
 */
function buildUserPrompt(context: AIContext, isRetry = false): string {
  const { currentConfig, userPrompt, siteMetadata } = context;

  // For retries, include full config to help fix errors
  // For initial requests, can summarize to save tokens
  const includeFullConfig = isRetry || shouldIncludeFullConfig(currentConfig);

  let prompt = '';

  if (includeFullConfig) {
    prompt = `Current Site Configuration:
\`\`\`json
${JSON.stringify(currentConfig, null, 2)}
\`\`\`

`;
  } else {
    // Summarize config to save tokens
    prompt = `Current Site Configuration Summary:
- Theme: ${currentConfig.theme}
- Pages: ${currentConfig.pages.length} (paths: ${currentConfig.pages.map(p => p.path).join(', ')})
- Header variant: ${currentConfig.header.variant}
- Footer variant: ${currentConfig.footer.variant}
- Total sections: ${currentConfig.pages.reduce((sum, p) => sum + p.sections.length, 0)}

Key section IDs to preserve:
${extractKeyIds(currentConfig)}

`;
  }

  if (siteMetadata) {
    prompt += `Site Context:
- Site ID: ${siteMetadata.siteId}
- Product Count: ${siteMetadata.productCount || 'Unknown'}
- Category Count: ${siteMetadata.categoryCount || 'Unknown'}

`;
  }

  if (isRetry) {
    prompt += `User Request:
${userPrompt}

IMPORTANT: This is a retry after validation errors. Please carefully fix all validation issues and return a complete, valid SiteConfig.`;
  } else {
    prompt += `User Request:
${userPrompt}

Please update the SiteConfig based on this request. Return the complete updated configuration as JSON. Remember to preserve all existing UUIDs unless explicitly removing sections.`;
  }

  return prompt;
}

/**
 * Determine if we should include full config or summarize
 * Include full config if config is small (< 5KB when stringified)
 */
function shouldIncludeFullConfig(config: SiteConfig): boolean {
  const configStr = JSON.stringify(config);
  return configStr.length < 5000; // ~5KB threshold
}

/**
 * Extract key IDs from config for summarization
 */
function extractKeyIds(config: SiteConfig): string {
  const ids: string[] = [];
  
  config.pages.forEach(page => {
    ids.push(`Page "${page.path}": ${page.id}`);
    page.sections.forEach(section => {
      ids.push(`  Section ${section.kind}: ${section.id}`);
    });
  });
  
  return ids.join('\n');
}

/**
 * Alternative: Use Anthropic Claude instead of OpenAI
 * Uncomment and modify if you prefer Claude
 */
/*
export async function generateSiteConfigClaude(context: AIContext, env: any): Promise<AIResponse> {
  const apiKey = env.ANTHROPIC_API_KEY;
  
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY not configured');
  }

  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildUserPrompt(context);

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 4096,
        system: systemPrompt,
        messages: [
          ...(context.conversationHistory || []),
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Anthropic API error: ${response.status} ${error}`);
    }

    const data = await response.json();
    const content = data.content[0]?.text;

    if (!content) {
      throw new Error('No response from Anthropic');
    }

    // Parse and validate similar to OpenAI version
    // ... (same parsing logic)
  } catch (error: any) {
    throw new Error(`AI generation failed: ${error.message}`);
  }
}
*/

