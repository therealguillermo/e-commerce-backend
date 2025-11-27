// Hono Env augmentation for Cloudflare bindings
declare module 'hono' {
  interface Env {
    Bindings: {
      DB: D1Database;
      TENANT_KV: KVNamespace;
      ASSETS: R2Bucket;
      // Stripe configuration (optional - can be set via wrangler.toml vars or secrets)
      STRIPE_SECRET_KEY?: string;
      STRIPE_WEBHOOK_SECRET?: string;
      STRIPE_ONBOARDING_RETURN_URL?: string;
      STRIPE_ONBOARDING_REFRESH_URL?: string;
      // Environment variable (optional)
      ENVIRONMENT?: string;
    };
  }
}

export {};


