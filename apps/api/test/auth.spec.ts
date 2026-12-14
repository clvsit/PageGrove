import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { and, eq, inArray } from 'drizzle-orm';
import { Test } from '@nestjs/testing';
import { ConfigModule, ConfigService } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import {
  accountListResponseSchema,
  createAccountRequestSchema,
  sessionResponseSchema,
} from '@pagegrove/contracts';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseModule } from '../src/database/database.module';
import { DatabaseService } from '../src/database/database.service';
import { AuthModule } from '../src/auth/auth.module';
import { AccountsModule } from '../src/accounts/accounts.module';
import { AccountsService } from '../src/accounts/accounts.service';
import { WorkspacesModule } from '../src/workspaces/workspaces.module';
import { configureApp } from '../src/configure-app';
import {
  authRateLimits,
  memberships,
  passwordCredentials,
  sessions,
  users,
  workspaces,
} from '../src/database/schema';

const origin = 'http://localhost:5173';
const password = 'Example-password-2026';
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

describe('M1 account, session and authorization flows with real SQL', () => {
  const client = new PGlite();
  const db = drizzle(client);
  let app: INestApplication;
  let accounts: AccountsService;
  let admin: { cookie: string; csrf: string; userId: string };
  let alice: { cookie: string; csrf: string; userId: string };
  let bob: { cookie: string; csrf: string; userId: string };

  const write = (path: string, session?: typeof admin) => {
    const call = request(app.getHttpServer())
      .post(`/api/v1${path}`)
      .set('Origin', origin)
      .set('X-PageGrove-Client', 'web');
    if (session) call.set('Cookie', session.cookie).set('X-CSRF-Token', session.csrf);
    return call;
  };
  const login = async (email: string) => {
    const response = await write('/auth/login').send({ email, password }).expect(200);
    expect(sessionResponseSchema.safeParse(response.body).success).toBe(true);
    const cookie = String(response.headers['set-cookie']![0]).split(';')[0]!;
    return {
      cookie,
      csrf: response.body.csrfToken as string,
      userId: response.body.user.id as string,
    };
  };

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: resolve(__dirname, '../drizzle') });
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => ({ NODE_ENV: 'test', WEB_ORIGIN: origin, SESSION_TTL_HOURS: 168 })],
        }),
        DatabaseModule,
        AuthModule,
        AccountsModule,
        WorkspacesModule,
      ],
    })
      .overrideProvider(DatabaseService)
      .useValue({ db })
      .compile();
    app = module.createNestApplication();
    configureApp(app, origin);
    await app.init();
    accounts = module.get(AccountsService);
    await accounts.create(
      createAccountRequestSchema.parse({
        email: 'admin@example.test',
        displayName: '管理员',
        password,
      }),
      true,
    );
    admin = await login('admin@example.test');
    for (const name of ['alice', 'bob']) {
      await write('/admin/users', admin)
        .send({ email: `${name}@example.test`, displayName: name, password })
        .expect(201);
    }
    alice = await login('alice@example.test');
    bob = await login('bob@example.test');
  });

  afterAll(async () => {
    await app?.close();
    await client.close();
  });

  it('never exposes signup and requires authentication for business data', async () => {
    await request(app.getHttpServer()).post('/api/v1/auth/register').send({}).expect(404);
    await request(app.getHttpServer()).get('/api/v1/workspaces').expect(401);
    await request(app.getHttpServer()).get('/api/v1/admin/users').expect(401);
  });

  it('creates a private owner workspace atomically, while owner does not imply site admin', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Cookie', alice.cookie)
      .expect(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].role).toBe('owner');
    await write('/admin/users', alice)
      .send({
        email: 'escalate@example.test',
        displayName: 'Escalate',
        password,
        siteRole: 'admin',
      })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Cookie', alice.cookie)
      .expect(403);
    const foreign = await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Cookie', bob.cookie);
    for (const session of [alice, admin]) {
      await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${foreign.body[0].id}`)
        .set('Cookie', session.cookie)
        .expect(404);
    }
    await request(app.getHttpServer())
      .get('/api/v1/workspaces/not-a-uuid')
      .set('Cookie', alice.cookie)
      .expect(404);
  });

  it('allows a member to read but only owner/admin to rename a workspace', async () => {
    const [space] = await db.select().from(memberships).where(eq(memberships.userId, alice.userId));
    await db
      .insert(memberships)
      .values({ userId: bob.userId, workspaceId: space!.workspaceId, role: 'member' });
    const path = `/api/v1/workspaces/${space!.workspaceId}`;
    await request(app.getHttpServer()).get(path).set('Cookie', bob.cookie).expect(200);
    await request(app.getHttpServer())
      .patch(path)
      .set('Origin', origin)
      .set('X-PageGrove-Client', 'web')
      .set('Cookie', bob.cookie)
      .set('X-CSRF-Token', bob.csrf)
      .send({ name: 'Denied' })
      .expect(403);
    await db
      .update(memberships)
      .set({ role: 'admin' })
      .where(
        and(eq(memberships.userId, bob.userId), eq(memberships.workspaceId, space!.workspaceId)),
      );
    await request(app.getHttpServer())
      .patch(path)
      .set('Origin', origin)
      .set('X-PageGrove-Client', 'web')
      .set('Cookie', bob.cookie)
      .set('X-CSRF-Token', bob.csrf)
      .send({ name: '新名称' })
      .expect(200);
    await db
      .delete(memberships)
      .where(
        and(eq(memberships.userId, bob.userId), eq(memberships.workspaceId, space!.workspaceId)),
      );
    await request(app.getHttpServer()).get(path).set('Cookie', bob.cookie).expect(404);
  });

  it('normalizes emails, rejects concurrent duplicate accounts, and returns no secrets', async () => {
    const input = { email: '  DUPLICATE@Example.Test  ', displayName: 'Duplicate', password };
    const results = await Promise.all([
      write('/admin/users', admin).send(input),
      write('/admin/users', admin).send(input),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(
      await db.select().from(users).where(eq(users.email, 'duplicate@example.test')),
    ).toHaveLength(1);
    const list = await request(app.getHttpServer())
      .get('/api/v1/admin/users?page=1')
      .set('Cookie', admin.cookie)
      .expect(200);
    expect(accountListResponseSchema.safeParse(list.body).success).toBe(true);
    expect(JSON.stringify(list.body)).not.toMatch(/password|csrf|tokenHash/);
    const loggedIn = await write('/auth/login')
      .send({ email: ' DUPLICATE@EXAMPLE.TEST ', password })
      .expect(200);
    expect(loggedIn.body.user.email).toBe('duplicate@example.test');
    await write('/admin/users', admin)
      .send({ email: 'bad@example.test', displayName: 'Bad', password: 'short' })
      .expect(400);
  });

  it('rolls back user, credential and workspace creation when the final step fails', async () => {
    const before = await db.select().from(workspaces);
    await client.exec(
      `CREATE FUNCTION fail_membership() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$; CREATE TRIGGER fail_membership BEFORE INSERT ON memberships FOR EACH ROW EXECUTE FUNCTION fail_membership();`,
    );
    try {
      const response = await write('/admin/users', admin)
        .send({ email: 'rollback@example.test', displayName: 'Rollback', password })
        .expect(500);
      expect(JSON.stringify(response.body)).not.toContain(password);
    } finally {
      await client.exec(
        'DROP TRIGGER fail_membership ON memberships; DROP FUNCTION fail_membership();',
      );
    }
    expect(
      await db.select().from(users).where(eq(users.email, 'rollback@example.test')),
    ).toHaveLength(0);
    expect(await db.select().from(workspaces)).toHaveLength(before.length);
    const orphan = await client.query(
      'select c.user_id from password_credentials c left join users u on u.id = c.user_id where u.id is null',
    );
    expect(orphan.rows).toHaveLength(0);
    expect(await db.select().from(passwordCredentials)).toHaveLength(
      (await db.select().from(users)).length,
    );
  });

  it('rejects forged origin, missing origin/client header and invalid CSRF tokens', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil.example')
      .set('X-PageGrove-Client', 'web')
      .send({ email: 'alice@example.test', password })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-PageGrove-Client', 'web')
      .send({ email: 'alice@example.test', password })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: 'alice@example.test', password })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .set('X-PageGrove-Client', 'web')
      .set('Cookie', alice.cookie)
      .send({})
      .expect(403);
    await write('/auth/logout', { ...alice, csrf: bob.csrf })
      .send({})
      .expect(403);
  });

  it('has generic login failures and persists throttling before costly verification', async () => {
    const known = await write('/auth/login')
      .send({ email: 'alice@example.test', password: 'wrong' })
      .expect(401);
    const unknown = await write('/auth/login')
      .send({ email: 'nobody@example.test', password: 'wrong' })
      .expect(401);
    expect(known.body.error).toEqual(unknown.body.error);
    const keyHash = digest('email:blocked@example.test');
    await db.insert(authRateLimits).values({ keyHash, attempts: 10, windowStartedAt: new Date() });
    const blocked = await write('/auth/login')
      .send({ email: 'blocked@example.test', password })
      .expect(429);
    expect(blocked.body.error.code).toBe('LOGIN_RATE_LIMITED');
    await db
      .update(authRateLimits)
      .set({ windowStartedAt: new Date(Date.now() - 16 * 60000) })
      .where(eq(authRateLimits.keyHash, keyHash));
    await write('/auth/login').send({ email: 'blocked@example.test', password }).expect(401);
    const ipHashes = ['127.0.0.1', '::ffff:127.0.0.1', '::1'].map((ip) => digest(`ip:${ip}`));
    await db
      .insert(authRateLimits)
      .values(ipHashes.map((keyHash) => ({ keyHash, attempts: 60, windowStartedAt: new Date() })))
      .onConflictDoUpdate({
        target: authRateLimits.keyHash,
        set: { attempts: 60, windowStartedAt: new Date() },
      });
    try {
      await write('/auth/login')
        .set('X-Forwarded-For', '203.0.113.99')
        .send({ email: 'unblocked-email@example.test', password })
        .expect(429);
    } finally {
      await db
        .update(authRateLimits)
        .set({ attempts: 0 })
        .where(inArray(authRateLimits.keyHash, ipHashes));
    }
  });

  it('stores only a token hash, expires sessions and rejects ambiguous cookies', async () => {
    const response = await write('/auth/login')
      .send({ email: 'alice@example.test', password })
      .expect(200);
    const cookie = String(response.headers['set-cookie']![0]);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).not.toMatch(/; Secure/i);
    const pair = cookie.split(';')[0]!;
    const token = pair.split('=')[1]!;
    const rows = await db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, digest(token)));
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(token);
    await request(app.getHttpServer())
      .get('/api/v1/auth/session')
      .set('Cookie', `${pair}; ${pair}`)
      .expect(401);
    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.tokenHash, digest(token)));
    const expired = await request(app.getHttpServer())
      .get('/api/v1/auth/session')
      .set('Cookie', pair)
      .expect(401);
    expect(String(expired.headers['set-cookie'])).toContain('Expires=Thu, 01 Jan 1970');
  });

  it('rotates a previous login cookie and revokes the active session on logout', async () => {
    const first = await login('bob@example.test');
    const second = await write('/auth/login', first)
      .send({ email: 'bob@example.test', password })
      .expect(200);
    const next = {
      cookie: String(second.headers['set-cookie']![0]).split(';')[0]!,
      csrf: second.body.csrfToken,
      userId: bob.userId,
    };
    await request(app.getHttpServer())
      .get('/api/v1/auth/session')
      .set('Cookie', first.cookie)
      .expect(401);
    await write('/auth/logout', next).send({}).expect(204);
    await request(app.getHttpServer())
      .get('/api/v1/auth/session')
      .set('Cookie', next.cookie)
      .expect(401);
  });

  it('refuses to bootstrap another admin and reloads site roles from the database', async () => {
    await expect(
      accounts.create(
        createAccountRequestSchema.parse({
          email: 'another-admin@example.test',
          displayName: 'Other',
          password,
        }),
        true,
      ),
    ).rejects.toThrow('站点管理员已存在');
    await db.update(users).set({ siteRole: 'user' }).where(eq(users.id, admin.userId));
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Cookie', admin.cookie)
      .expect(403);
    await db.update(users).set({ siteRole: 'admin' }).where(eq(users.id, admin.userId));
  });

  it('uses host-only Secure cookies in production and clears the same cookie on logout', async () => {
    const config = app.get(ConfigService);
    config.set('NODE_ENV', 'production');
    try {
      const response = await write('/auth/login')
        .send({ email: 'alice@example.test', password })
        .expect(200);
      const header = String(response.headers['set-cookie']![0]);
      expect(header).toMatch(/^__Host-pagegrove_session=/);
      expect(header).toMatch(/; Secure/);
      expect(header).not.toMatch(/Domain=/i);
      expect(header).toMatch(/HttpOnly/);
      expect(header).toMatch(/SameSite=Lax/);
      const result = await write('/auth/logout', {
        cookie: header.split(';')[0]!,
        csrf: response.body.csrfToken,
        userId: alice.userId,
      })
        .send({})
        .expect(204);
      expect(String(result.headers['set-cookie'])).toMatch(/__Host-pagegrove_session=.*Secure/);
      expect(String(result.headers['set-cookie'])).toContain('Expires=Thu, 01 Jan 1970');
    } finally {
      config.set('NODE_ENV', 'test');
    }
  });
});
