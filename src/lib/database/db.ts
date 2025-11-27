import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../../db/schema';

export function createDb(env: any) {
  if (!env?.DB) {
    // Provide more diagnostic information
    const envKeys = env ? Object.keys(env).join(', ') : 'env is null/undefined';
    throw new Error(
      `Database binding not available. Make sure DB is configured in wrangler.toml.\n` +
      `Available env keys: ${envKeys}\n` +
      `If using --local, ensure --persist-to=.wrangler/state is set and migrations are applied.`
    );
  }
  return drizzle(env.DB, { schema });
}

export type Database = ReturnType<typeof createDb>;
