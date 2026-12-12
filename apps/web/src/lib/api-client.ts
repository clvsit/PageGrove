export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly requestId: string | null,
  ) {
    super(`请求失败（HTTP ${status}）`);
    this.name = 'ApiError';
  }
}

export async function apiGet(path: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(`/api/v1${path}`, {
    signal,
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new ApiError(response.status, response.headers.get('x-request-id'));
  return response.json();
}
