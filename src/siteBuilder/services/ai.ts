// src/siteBuilder/services/ai.ts
// AI service for generating SiteConfig from user prompts

import type { SiteConfig } from '../schema.zod';
import { siteConfigSchema } from '../schema.zod';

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
 * Generate SiteConfig from user prompt using OpenAI
 * 
 * PLACEHOLDER: You need to set OPENAI_API_KEY in your environment variables
 * or wrangler.toml secrets
 */
export async function generateSiteConfig(context: AIContext, env: any): Promise<AIResponse> {
  const apiKey = env.OPENAI_API_KEY;
  
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY not configured. Please set it in your environment variables or wrangler secrets.');
  }

  // Build system prompt with schema documentation
  const systemPrompt = buildSystemPrompt();

  // Build user prompt with current config and user request
  const userPrompt = buildUserPrompt(context);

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
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${response.status} ${error}`);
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

    // Validate the config
    const validated = siteConfigSchema.parse(config);

    return {
      config: validated,
      message,
      reasoning,
    };
  } catch (error: any) {
    console.error('Error calling OpenAI:', error);
    throw new Error(`AI generation failed: ${error.message}`);
  }
}

/**
 * Build system prompt with schema documentation
 */
function buildSystemPrompt(): string {
  return `You are an expert website builder assistant. Your job is to help users create and modify website configurations.

You work with a SiteConfig JSON schema that defines:
- Site-wide settings (theme, colors, typography)
- Header and footer configuration
- Pages with sections (hero, product listings, categories, etc.)

IMPORTANT RULES:
1. Always return valid JSON matching the SiteConfig schema
2. When modifying a configuration, preserve existing IDs (UUIDs) unless the user explicitly wants to remove sections
3. Make incremental changes based on user requests - don't rewrite everything unless asked
4. Ensure all required fields are present
5. Use appropriate section types for the user's intent
6. Return a JSON object with this structure:
   {
     "config": { ...SiteConfig... },
     "message": "Brief description of what changed",
     "reasoning": "Optional explanation of your decisions"
   }

SECTION TYPES AVAILABLE:
- hero: Hero section with heading, subheading, buttons
- showcase: Product showcase section
- productListing: Display products (supports grid/list/carousel views)
- categoryNav: Category navigation
- featureList: List of features
- imageGallery: Image gallery
- testimonials: Customer testimonials
- richText: Rich text content
- callToAction: CTA section
- newsletterSignup: Newsletter signup form
- contactForm: Contact form
- customHtml: Custom HTML (use sparingly)
- row: Horizontal layout container
- column: Vertical layout container
- sidebarLayout: Sidebar + main content layout
- sectionGroup: Group of sections

LAYOUT PRIMITIVES:
- Use "row" for horizontal layouts
- Use "column" for vertical layouts
- Use "sidebarLayout" for sidebar + main content
- Use "sectionGroup" to group related sections

RESPONSIVE DESIGN:
- Many properties support Responsive<T> which can be:
  - A single value: "center"
  - An object: { mobile: "left", tablet: "center", desktop: "center" }

Always ensure your response is valid JSON that matches the SiteConfig schema exactly.`;
}

/**
 * Build user prompt with current config and request
 */
function buildUserPrompt(context: AIContext): string {
  const { currentConfig, userPrompt, siteMetadata } = context;

  let prompt = `Current Site Configuration:
\`\`\`json
${JSON.stringify(currentConfig, null, 2)}
\`\`\`

`;

  if (siteMetadata) {
    prompt += `Site Context:
- Site ID: ${siteMetadata.siteId}
- Product Count: ${siteMetadata.productCount || 'Unknown'}
- Category Count: ${siteMetadata.categoryCount || 'Unknown'}

`;
  }

  prompt += `User Request:
${userPrompt}

Please update the SiteConfig based on this request. Return the complete updated configuration as JSON.`;

  return prompt;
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

