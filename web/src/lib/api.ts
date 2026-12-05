import type { ApiError } from '../../../shared/types';

export class ApiFail extends Error {
  constructor(public status: number, public body: ApiError) { super(body.error); }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; raw?: Blob } = {}): Promise<T> {
  const res = await fetch('/api' + path, {
    method: opts.method ?? (opts.body !== undefined || opts.raw ? 'POST' : 'GET'),
    credentials: 'same-origin',
    headers: opts.raw ? { 'content-type': opts.raw.type || 'application/octet-stream' } : opts.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
  const data = await res.json().catch(() => ({ error: 'Something went wrong', code: 'bad_response' }));
  if (!res.ok) throw new ApiFail(res.status, data);
  return data as T;
}

export const errText = (e: unknown, fallback = 'Something went wrong. Try again') => (e instanceof ApiFail ? e.message : fallback);

export const upload = (blob: Blob) => api<{ key: string; url: string }>('/uploads', { raw: blob });

export const shareUrl = (handle: string | null, slug: string) => `${location.origin}/@${handle ?? ''}/${slug}`;

export const count = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
