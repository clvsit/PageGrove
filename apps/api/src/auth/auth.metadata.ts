import { SetMetadata } from '@nestjs/common';
import type { SiteRole, WorkspaceRole } from '@pagegrove/contracts';

export const PUBLIC_ROUTE = 'pagegrove.public';
export const SITE_ROLES = 'pagegrove.site-roles';
export const WORKSPACE_ROLES = 'pagegrove.workspace-roles';
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const SiteRoles = (...roles: SiteRole[]) => SetMetadata(SITE_ROLES, roles);
export const WorkspaceRoles = (...roles: WorkspaceRole[]) => SetMetadata(WORKSPACE_ROLES, roles);
