import { queryOptions } from '@tanstack/vue-query';
import { sessionResponseSchema, type LoginRequest } from '@pagegrove/contracts';
import { ApiError, apiRequest } from '../../lib/api-client';
import { queryClient } from '../../lib/query-client';

export const sessionOptions = queryOptions({
  queryKey: ['auth', 'session'] as const,
  retry: false,
  staleTime: 30000,
  queryFn: async ({ signal }) => {
    try {
      return sessionResponseSchema.parse(
        await apiRequest('/auth/session', { signal, quietUnauthorized: true }),
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});

export async function login(input: LoginRequest) {
  const session = sessionResponseSchema.parse(
    await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
      quietUnauthorized: true,
    }),
  );
  await queryClient.cancelQueries();
  queryClient.clear();
  queryClient.setQueryData(sessionOptions.queryKey, session);
  return session;
}

export async function logout() {
  try {
    await apiRequest('/auth/logout', { method: 'POST', body: '{}', quietUnauthorized: true });
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) throw error;
  }
  await queryClient.cancelQueries();
  queryClient.clear();
}

export function safeReturnTo(value: unknown): string {
  return typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\') &&
    !value.startsWith('/login')
    ? value
    : '/';
}
