import { beforeEach } from 'vitest';
import { drizzle } from 'drizzle-orm/d1';
import { migrate } from 'drizzle-orm/d1/migrator';
import * as schema from '../db/schema';

// Setup test database
beforeEach(async (ctx) => {
  // Create a fresh D1 database for each test
  const db = drizzle(ctx.env.DB, { schema });
  
  // Run migrations
  await migrate(db, { migrationsFolder: './drizzle' });
  
  // Store db in context for tests
  ctx.db = db;
});
