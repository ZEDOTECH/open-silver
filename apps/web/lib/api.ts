import type { ContentDocument, ApiResponse } from '@silver/contracts';
import { notFound } from 'next/navigation';
import { SITE_THEMES, type SiteTheme } from '@silver/contracts';
export const base = () => process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
export const publicBase = () => process.env.PUBLIC_API_URL ?? 'http://localhost:4000';
/** Admin (content studio) base URL for staff "edit this page" links. */
export const adminBase = () => process.env.PUBLIC_ADMIN_URL ?? 'http://localhost:5173';
export async function get<T = any>(path: string): Promise<T> {
  const r = await fetch(base() + '/api/v1/' + path, { cache: 'no-store' });
  if (r.status === 404) notFound();
  if (!r.ok) {
    const e = await r.json().catch(() => null);
    throw new Error(e?.error?.message ?? '內容目前無法取得');
  }
  return r.json();
}
/**
 * The design used where a URL names none (the bare "/" route and legacy preview links): the
 * "default_theme" of the Traditional Chinese site settings, the site's default language. Falls back to
 * "studio" when unset or when the API cannot answer.
 */
export async function siteDefaultTheme(): Promise<SiteTheme> {
  try {
    const r = await fetch(base() + '/api/v1/site?locale=zh-TW', { cache: 'no-store' });
    const value = r.ok ? (await r.json())?.data?.data?.default_theme : undefined;
    return SITE_THEMES.includes(value) ? value : 'studio';
  } catch {
    return 'studio';
  }
}
export const content = (type: string, locale: string) =>
  get<ApiResponse<ContentDocument[]>>(`content/${encodeURIComponent(type)}?locale=${locale}`);
/** Stored-link routing lives in @silver/blocks so the editor canvas resolves links the same way. */
export { siteHref as href } from '@silver/blocks';
