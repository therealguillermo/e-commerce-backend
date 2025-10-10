import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../../db/schema';

export function createDb(env: any) {
  return drizzle(env.DB, { schema });
}

export type Database = ReturnType<typeof createDb>;
