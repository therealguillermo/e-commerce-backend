import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../../db/schema';

export function createDb(env: any) {
  if (!env?.DB) {
    throw new Error('Database binding not available. Make sure DB is configured in wrangler.toml');
  }
  return drizzle(env.DB, { schema });
}

export type Database = ReturnType<typeof createDb>;
