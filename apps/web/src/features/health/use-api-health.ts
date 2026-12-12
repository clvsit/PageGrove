import { useQuery } from '@tanstack/vue-query';
import { healthResponseSchema } from '@pagegrove/contracts';
import { apiGet } from '../../lib/api-client';

export function useApiHealth() {
  return useQuery({
    queryKey: ['health', 'live'],
    queryFn: async ({ signal }) => healthResponseSchema.parse(await apiGet('/health/live', signal)),
  });
}
