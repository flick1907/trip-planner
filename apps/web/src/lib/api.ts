import type { ErrorEnvelope, ErrorCode } from '@rendezvous/shared';

const BASE = '/api/v1';
let accessToken: string | null = null;
export const setAccessToken = (t: string | null) => void (accessToken = t);
export const getAccessToken = () => accessToken;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorEnvelope['error']['details'],
  ) {
    super(message);
  }
}

// Single-flight: concurrent callers share one refresh, so a rotated token is never reused
// (reuse revokes the whole session family server-side).
let refreshing: Promise<boolean> | null = null;
export function refreshAccessToken(): Promise<boolean> {
  refreshing ??= fetch(`${BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-Requested-With': 'fetch' },
  })
    .then(async (r) => {
      const body = r.ok ? await r.json() : null;
      setAccessToken(body?.data?.accessToken ?? null);
      return r.ok;
    })
    .catch(() => false)
    .finally(() => (refreshing = null));
  return refreshing;
}

type Opts = { method?: string; body?: unknown; retry?: boolean };

export async function api<T>(
  path: string,
  { method = 'GET', body, retry = true }: Opts = {},
): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    credentials: 'same-origin',
    headers: {
      'X-Requested-With': 'fetch',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && retry && accessToken && (await refreshAccessToken()))
    return api(path, { method, body, retry: false });
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (json as ErrorEnvelope | null)?.error;
    throw new ApiError(
      res.status,
      e?.code ?? 'INTERNAL',
      e?.message ?? 'Something went wrong',
      e?.details,
    );
  }
  return (json as { data: T }).data;
}
