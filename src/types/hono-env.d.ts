// Hono Env augmentation for Cloudflare bindings
declare module 'hono' {
  interface Env {
    Bindings: {
      DB: D1Database;
      TENANT_KV: KVNamespace;
      ASSETS: R2Bucket;
    };
  }
}

export {};


