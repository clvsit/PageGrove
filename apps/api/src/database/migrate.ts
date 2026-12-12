import { config } from 'dotenv';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { validateEnvironment } from '../config/environment';

async function main() {
  config({
    path: [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')],
    quiet: true,
  });
  const environment = validateEnvironment(process.env);
  const pool = new Pool({
    connectionString: environment.DATABASE_URL,
    max: 1,
    connectionTimeoutMillis: 5000,
  });
  try {
    await migrate(drizzle(pool), { migrationsFolder: resolve(__dirname, '../../drizzle') });
    console.log('Database migrations applied.');
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error('Database migration failed. Check database connectivity and migration files.');
  process.exitCode = 1;
});
