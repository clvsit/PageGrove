import { Body, Controller, Get, Inject, Patch, Req, UseGuards } from '@nestjs/common';
import { renameWorkspaceRequestSchema } from '@pagegrove/contracts';
import { WorkspaceRoles } from '../auth/auth.metadata';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { parseInput } from '../common/application-error';
import { WorkspaceGuard } from './workspace.guard';
import { WorkspacesService } from './workspaces.service';

@Controller('workspaces')
export class WorkspacesController {
  constructor(@Inject(WorkspacesService) private readonly workspaces: WorkspacesService) {}
  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.workspaces.list(request.auth.user.id);
  }
  @Get(':workspaceId')
  @UseGuards(WorkspaceGuard)
  detail(@Req() request: AuthenticatedRequest) {
    return request.workspace;
  }
  @Patch(':workspaceId')
  @UseGuards(WorkspaceGuard)
  @WorkspaceRoles('owner', 'admin')
  rename(@Body() body: unknown, @Req() request: AuthenticatedRequest) {
    return this.workspaces.rename(
      request.auth.user.id,
      request.workspace.id,
      parseInput(renameWorkspaceRequestSchema, body).name,
    );
  }
}
