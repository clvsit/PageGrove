import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { LoginRequest, SessionResponse } from '@pagegrove/contracts';
import { DatabaseService } from '../database/database.service';
import { passwordCredentials, sessions, users } from '../database/schema';
import { ApplicationError } from '../common/application-error';
import type { Environment } from '../config/environment';
import { PasswordService } from './password.service';
import { LoginLimiterService } from './login-limiter.service';

const userFields = {
  id: users.id,
  email: users.email,
  displayName: users.displayName,
  siteRole: users.siteRole,
};
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(LoginLimiterService) private readonly limiter: LoginLimiterService,
    @Inject(ConfigService) private readonly config: ConfigService<Environment, true>,
  ) {}

  async login(input: LoginRequest, ip: string, previousToken: string | null) {
    await this.limiter.consume(input.email, ip);
    const [account] = await this.database.db
      .select({ user: userFields, passwordHash: passwordCredentials.passwordHash })
      .from(users)
      .innerJoin(passwordCredentials, eq(passwordCredentials.userId, users.id))
      .where(eq(users.email, input.email));
    const valid = await this.passwords.verify(input.password, account?.passwordHash ?? null);
    if (!valid || !account)
      throw new ApplicationError(401, 'INVALID_CREDENTIALS', '邮箱或密码不正确');
    const token = randomBytes(32).toString('hex');
    const csrfToken = randomBytes(32).toString('hex');
    const expiresAt = new Date(
      Date.now() + this.config.get('SESSION_TTL_HOURS', { infer: true }) * 3600000,
    );
    await this.database.db.transaction(async (tx) => {
      await tx.delete(sessions).where(lte(sessions.expiresAt, new Date()));
      if (previousToken)
        await tx.delete(sessions).where(eq(sessions.tokenHash, digest(previousToken)));
      await tx
        .insert(sessions)
        .values({ tokenHash: digest(token), userId: account.user.id, csrfToken, expiresAt });
    });
    const session: SessionResponse = {
      user: account.user,
      csrfToken,
      expiresAt: expiresAt.toISOString(),
    };
    return { token, expiresAt, session };
  }

  async findSession(token: string) {
    const tokenHash = digest(token);
    const [row] = await this.database.db
      .select({ user: userFields, csrfToken: sessions.csrfToken, expiresAt: sessions.expiresAt })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())));
    if (!row) return null;
    return {
      user: row.user,
      csrfToken: row.csrfToken,
      expiresAt: row.expiresAt.toISOString(),
      tokenHash,
    };
  }

  async logout(tokenHash: string) {
    await this.database.db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }
}
