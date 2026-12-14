// Ephemeral browser-test server. No production data or persistent credentials.
import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { Test } from '@nestjs/testing';
import { resolve } from 'node:path';
import { createAccountRequestSchema } from '@pagegrove/contracts';
import { AppModule } from '../src/app.module';
import { AccountsService } from '../src/accounts/accounts.service';
import { DatabaseService } from '../src/database/database.service';
import { memberships, workspaces } from '../src/database/schema';
import { configureApp } from '../src/configure-app';

async function main() {
  console.log('Browser fixture: migrating ephemeral database');
  const client = new PGlite();
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: resolve(__dirname, '../drizzle') });
  console.log('Browser fixture: initializing API');
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DatabaseService)
    .useValue({ db, ping: () => client.query('select 1') })
    .compile();
  const accounts = module.get(AccountsService);
  console.log('Browser fixture: creating test administrator');
  const admin = await accounts.create(
    createAccountRequestSchema.parse({
      email: 'admin@example.test',
      displayName: '测试管理员',
      password: 'Browser-test-password-2026',
      siteRole: 'admin',
    }),
    true,
  );
  const [space] = await db.insert(workspaces).values({ name: '共享测试空间' }).returning();
  await db.insert(memberships).values({ userId: admin.id, workspaceId: space!.id, role: 'member' });
  const app = module.createNestApplication();
  configureApp(app, 'http://127.0.0.1:4173');
  await app.listen(4300, '127.0.0.1');
  console.log('Browser fixture: ready on port 4300');
  const stop = async () => {
    await app.close();
    await client.close();
    process.exit(0);
  };
  process.once('SIGTERM', () => {
    void stop();
  });
  process.once('SIGINT', () => {
    void stop();
  });
}

main().catch(() => {
  console.error('Browser test server startup failed');
  process.exitCode = 1;
});
