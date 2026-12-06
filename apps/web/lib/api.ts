import type { ContentDocument, ApiResponse } from '@silver/contracts';
import { notFound } from 'next/navigation';
export const base = () => process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
export const publicBase = () => process.env.PUBLIC_API_URL ?? 'http://localhost:4000';
export async function get<T = any>(path: string): Promise<T> {
  const r = await fetch(base() + '/api/v1/' + path, { cache: 'no-store' });
  if (r.status === 404) notFound();
  if (!r.ok) {
    const e = await r.json().catch(() => null);
    throw new Error(e?.error?.message ?? '內容目前無法取得');
  }
  return r.json();
}
export const content = (type: string, locale: string) =>
  get<ApiResponse<ContentDocument[]>>(`content/${encodeURIComponent(type)}?locale=${locale}`);
export function href(value: string, theme: string, locale: string) {
  if (value.startsWith('/') && !value.startsWith('//'))
    return `/${theme}/${locale}${value === '/' ? '' : value}`;
  return /^(https?:\/\/|mailto:|#)/.test(value) && !/[\\\u0000-\u0020]/.test(value) ? value : '#';
}
