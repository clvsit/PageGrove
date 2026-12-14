import type { Request } from 'express';
import type { SessionResponse, WorkspaceSummary } from '@pagegrove/contracts';

export interface AuthenticatedRequest extends Request {
  auth: SessionResponse & { tokenHash: string };
  workspace: WorkspaceSummary;
}
