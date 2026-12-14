import { Inject, Injectable } from '@nestjs/common';
import { asc, count, eq, sql } from 'drizzle-orm';
import type { CreateAccountRequest } from '@pagegrove/contracts';
import { DatabaseService } from '../database/database.service';
import { memberships, passwordCredentials, users, workspaces } from '../database/schema';
import { ApplicationError } from '../common/application-error';
import { PasswordService } from '../auth/password.service';

const userFields = {
  id: users.id,
  email: users.email,
  displayName: users.displayName,
  siteRole: users.siteRole,
};

@Injectable()
export class AccountsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PasswordService) private readonly passwords: PasswordService,
  ) {}

  async create(input: CreateAccountRequest, bootstrap = false) {
    const passwordHash = await this.passwords.hash(input.password);
    try {
      return await this.database.db.transaction(async (tx) => {
        if (bootstrap) {
          await tx.execute(sql`select pg_advisory_xact_lock(173510001)`);
          const existing = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.siteRole, 'admin'))
            .limit(1);
          if (existing.length)
            throw new ApplicationError(
              409,
              'ADMIN_EXISTS',
              '站点管理员已存在，请通过网页后台创建账号',
            );
        }
        const [user] = await tx
          .insert(users)
          .values({
            email: input.email,
            displayName: input.displayName,
            siteRole: bootstrap ? 'admin' : input.siteRole,
          })
          .returning(userFields);
        await tx.insert(passwordCredentials).values({ userId: user!.id, passwordHash });
        const [workspace] = await tx
          .insert(workspaces)
          .values({ name: `${input.displayName}的空间` })
          .returning({ id: workspaces.id });
        await tx
          .insert(memberships)
          .values({ userId: user!.id, workspaceId: workspace!.id, role: 'owner' });
        return user!;
      });
    } catch (error) {
      let cause: unknown = error;
      for (let depth = 0; cause && typeof cause === 'object' && depth < 5; depth++) {
        if ('code' in cause && cause.code === '23505')
          throw new ApplicationError(409, 'EMAIL_IN_USE', '该邮箱已存在，请使用其他邮箱');
        cause = 'cause' in cause ? cause.cause : null;
      }
      throw error;
    }
  }

  async list(page: number) {
    const pageSize = 20;
    const [result, totals] = await Promise.all([
      this.database.db
        .select({ ...userFields, createdAt: users.createdAt })
        .from(users)
        .orderBy(asc(users.createdAt), asc(users.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database.db.select({ total: count() }).from(users),
    ]);
    return {
      items: result.map((user) => ({ ...user, createdAt: user.createdAt.toISOString() })),
      page,
      pageSize,
      total: totals[0]!.total,
    };
  }
}
