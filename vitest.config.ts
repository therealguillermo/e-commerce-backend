import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'miniflare',
    environmentOptions: {
      bindings: {
        DB: 'test-db',
        TENANT_KV: 'test-tenant-kv',
        ASSETS: 'test-assets',
      },
    },
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
