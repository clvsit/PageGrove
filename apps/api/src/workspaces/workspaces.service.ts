import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service';
import { memberships, workspaces } from '../database/schema';
import { ApplicationError } from '../common/application-error';

@Injectable()
export class WorkspacesService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}
  async list(userId: string) {
    return this.database.db
      .select({ id: workspaces.id, name: workspaces.name, role: memberships.role })
      .from(workspaces)
      .innerJoin(memberships, eq(memberships.workspaceId, workspaces.id))
      .where(eq(memberships.userId, userId))
      .orderBy(asc(workspaces.createdAt), asc(workspaces.id));
  }
  async find(userId: string, workspaceId: string) {
    const [workspace] = await this.database.db
      .select({ id: workspaces.id, name: workspaces.name, role: memberships.role })
      .from(workspaces)
      .innerJoin(memberships, eq(memberships.workspaceId, workspaces.id))
      .where(and(eq(workspaces.id, workspaceId), eq(memberships.userId, userId)));
    if (!workspace)
      throw new ApplicationError(404, 'WORKSPACE_NOT_FOUND', '空间不存在或你无权访问');
    return workspace;
  }
  async rename(userId: string, workspaceId: string, name: string) {
    // Re-check membership in the write statement, including permission changes after the guard.
    const changed = await this.database.db
      .update(workspaces)
      .set({ name, updatedAt: new Date() })
      .where(
        and(
          eq(workspaces.id, workspaceId),
          // Correlated authorization stays atomic with the update.
          eq(
            workspaces.id,
            this.database.db
              .select({ id: memberships.workspaceId })
              .from(memberships)
              .where(
                and(
                  eq(memberships.workspaceId, workspaceId),
                  eq(memberships.userId, userId),
                  inArray(memberships.role, ['owner', 'admin']),
                ),
              ),
          ),
        ),
      )
      .returning();
    if (!changed.length)
      throw new ApplicationError(403, 'FORBIDDEN', '空间权限已变更，请刷新后重试');
    return this.find(userId, workspaceId);
  }
}
