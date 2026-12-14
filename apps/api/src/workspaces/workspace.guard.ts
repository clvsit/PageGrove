import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { z } from 'zod';
import type { WorkspaceRole } from '@pagegrove/contracts';
import { WORKSPACE_ROLES } from '../auth/auth.metadata';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { ApplicationError } from '../common/application-error';
import { WorkspacesService } from './workspaces.service';

@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(
    @Inject(WorkspacesService) private readonly workspaces: WorkspacesService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const parsed = z.uuid().safeParse(request.params.workspaceId);
    if (!parsed.success)
      throw new ApplicationError(404, 'WORKSPACE_NOT_FOUND', '空间不存在或你无权访问');
    request.workspace = await this.workspaces.find(request.auth.user.id, parsed.data);
    const roles = this.reflector.getAllAndOverride<WorkspaceRole[]>(WORKSPACE_ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (roles && !roles.includes(request.workspace.role))
      throw new ApplicationError(403, 'FORBIDDEN', '你没有修改此空间的权限');
    return true;
  }
}
