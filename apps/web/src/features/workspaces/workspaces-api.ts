import { queryOptions } from '@tanstack/vue-query';
import { workspaceListSchema } from '@pagegrove/contracts';
import { apiGet } from '../../lib/api-client';

export const workspacesOptions = queryOptions({
  queryKey: ['workspaces', 'list'] as const,
  queryFn: async ({ signal }) => workspaceListSchema.parse(await apiGet('/workspaces', signal)),
});
