import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { lt, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service';
import { authRateLimits } from '../database/schema';
import { ApplicationError } from '../common/application-error';

const windowMs = 15 * 60 * 1000;

@Injectable()
export class LoginLimiterService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async consume(email: string, ip: string): Promise<void> {
    const now = new Date();
    await this.database.db
      .delete(authRateLimits)
      .where(lt(authRateLimits.windowStartedAt, new Date(now.getTime() - 86400000)));
    for (const [key, limit] of [
      [`ip:${ip}`, 60],
      [`email:${email}`, 10],
    ] as const) {
      const keyHash = createHash('sha256').update(key).digest('hex');
      const cutoff = new Date(now.getTime() - windowMs).toISOString();
      const [counter] = await this.database.db
        .insert(authRateLimits)
        .values({ keyHash, attempts: 1, windowStartedAt: now })
        .onConflictDoUpdate({
          target: authRateLimits.keyHash,
          set: {
            attempts: sql`case when ${authRateLimits.windowStartedAt} <= ${cutoff}::timestamptz then 1 else least(${authRateLimits.attempts} + 1, ${limit + 1}) end`,
            windowStartedAt: sql`case when ${authRateLimits.windowStartedAt} <= ${cutoff}::timestamptz then ${now.toISOString()}::timestamptz else ${authRateLimits.windowStartedAt} end`,
          },
        })
        .returning();
      if (counter!.attempts > limit) {
        throw new ApplicationError(
          429,
          'LOGIN_RATE_LIMITED',
          '登录尝试过于频繁，请在 15 分钟后重试',
        );
      }
    }
  }
}
