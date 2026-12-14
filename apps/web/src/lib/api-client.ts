import type { SessionResponse } from '@pagegrove/contracts';
import { queryClient } from './query-client';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly requestId: string | null,
    message = `请求失败（HTTP ${status}）`,
    readonly code = `HTTP_${status}`,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest(
  path: string,
  options: RequestInit & { quietUnauthorized?: boolean } = {},
): Promise<unknown> {
  const { quietUnauthorized, ...init } = options;
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  headers.set('X-PageGrove-Client', 'web');
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  const csrfToken = queryClient.getQueryData<SessionResponse | null>([
    'auth',
    'session',
  ])?.csrfToken;
  if (csrfToken) headers.set('X-CSRF-Token', csrfToken);
  const response = await fetch(`/api/v1${path}`, {
    ...init,
    signal: init.signal
      ? AbortSignal.any([init.signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
    credentials: 'include',
    headers,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (response.status === 401 && !quietUnauthorized)
      window.dispatchEvent(new Event('pagegrove:unauthorized'));
    throw new ApiError(
      response.status,
      response.headers.get('x-request-id'),
      typeof data?.error?.message === 'string' ? data.error.message : undefined,
      typeof data?.error?.code === 'string' ? data.error.code : undefined,
      data?.error?.fieldErrors,
    );
  }
  if (response.status === 204) return undefined;
  return response.json();
}

export const apiGet = (path: string, signal?: AbortSignal) => apiRequest(path, { signal });

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return '暂时无法连接服务，请检查网络后重试';
}
