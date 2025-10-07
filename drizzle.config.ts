import { defineConfig } from "drizzle-kit";
import { existsSync } from "fs";

// Check if we're running locally (local D1 database exists)
const isLocal = existsSync("./.wrangler/state/v3/d1/miniflare-D1DatabaseObject");

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
  dbCredentials: isLocal
    ? {
        // Local D1 (SQLite emulator)
        url: "./.wrangler/state/v3/d1/miniflare-D1DatabaseObject/d60cf5555f23aa5885a86cac5e5cff878e550ff657a9fc7bb6e7ca7373fd7bfc.sqlite",
      }
    : {
        // Remote D1 (Cloudflare) - for studio, we'll use local for now
        url: "./.wrangler/state/v3/d1/miniflare-D1DatabaseObject/d60cf5555f23aa5885a86cac5e5cff878e550ff657a9fc7bb6e7ca7373fd7bfc.sqlite",
      },
});
  