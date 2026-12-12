import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pageDocuments, pages, users, workspaces } from '../src/database/schema';

describe('initial database migration', () => {
  const client = new PGlite();
  const db = drizzle(client);
  const migrationsFolder = resolve(__dirname, '../drizzle');
  let userId: string;
  let workspaceId: string;
  let otherWorkspaceId: string;
  let parentId: string;

  beforeAll(async () => {
    await migrate(db, { migrationsFolder });
    userId = (
      await db.insert(users).values({ email: 'dev@example.test', displayName: 'Dev' }).returning()
    )[0]!.id;
    const spaces = await db
      .insert(workspaces)
      .values([{ name: 'One' }, { name: 'Two' }])
      .returning();
    workspaceId = spaces[0]!.id;
    otherWorkspaceId = spaces[1]!.id;
    parentId = (await db.insert(pages).values({ workspaceId, createdBy: userId }).returning())[0]!
      .id;
  });

  afterAll(async () => {
    await client.close();
  });

  it('can be applied twice without destroying existing records', async () => {
    await migrate(db, { migrationsFolder });
    expect(await db.select().from(pages)).toHaveLength(1);
  });

  it('rejects a parent from another workspace and direct self-parenting', async () => {
    await expect(
      db.insert(pages).values({ workspaceId: otherWorkspaceId, parentId, createdBy: userId }),
    ).rejects.toThrow();
    const id = '00000000-0000-4000-8000-000000000001';
    await expect(
      db.insert(pages).values({ id, workspaceId, parentId: id, createdBy: userId }),
    ).rejects.toThrow();
  });

  it('stores an initial document with valid revision and rejects an invalid revision', async () => {
    const result = await db.insert(pageDocuments).values({ pageId: parentId }).returning();
    expect(result[0]?.content).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
    expect(result[0]?.revision).toBe(0);
    const page = (
      await db.insert(pages).values({ workspaceId, parentId, createdBy: userId }).returning()
    )[0]!;
    await expect(
      db.insert(pageDocuments).values({ pageId: page.id, revision: -1 }),
    ).rejects.toThrow();
  });
});
