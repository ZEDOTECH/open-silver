import {
  entryPath,
  PUBLISH_STATUS_LABELS,
  siteUrl,
  type Locale,
  type PublishStatus,
} from '@silver/contracts';
import { api, send } from './api';
import { storedTheme } from './canvas';

/** Public website origin (same setting as the top-bar link). */
export const WEB_URL: string = import.meta.env?.VITE_WEB_URL ?? 'http://localhost:3000';

const tones: Record<PublishStatus, string> = {
  draft: 'amber',
  published: 'green',
  changed: 'blue',
  archived: 'grey',
};
/** Short language chip text (「中文」/「EN」); never the raw locale code. */
export const localeName = (locale: string) => (locale === 'en' ? 'EN' : '中文');
/** Full language name for tabs and sentences. */
export const localeLongName = (locale: string) => (locale === 'en' ? 'English' : '繁體中文');

const STATUS_HINTS: Record<PublishStatus, string> = {
  draft: '草稿（未發布）：尚未顯示在網站上，只有後台看得到。',
  published: '已發布：網站正在顯示這個版本。',
  changed: '已發布・有未發布修改：網站顯示的是上次發布的版本，最新修改尚未發布。',
  archived: '已封存：已從網站與列表移除，可從「檢視已封存」還原。',
};

/** Status of one translation as reported by the admin API (status is added server-side). */
export function translationStatus(entry: any, locale: string): PublishStatus | null {
  if (entry?.archived) return 'archived';
  const t = entry?.translations?.find((t: any) => t.locale === locale);
  if (!t) return null;
  return (t.status as PublishStatus) ?? (t.published ? 'published' : 'draft');
}

/** One publication-state chip; with `locale` it is prefixed by the language. */
export function StatusPill({ status, locale }: { status: PublishStatus | null; locale?: string }) {
  return (
    <span
      className={'pill status-pill ' + (status ? tones[status] : '')}
      title={status ? STATUS_HINTS[status] : '這個語言還沒有內容。'}
    >
      {locale && <b>{localeName(locale)}</b>}
      {status ? PUBLISH_STATUS_LABELS[status] : '尚未建立'}
    </span>
  );
}

/** Live URL of a published translation in the editor's preview design, or null when not live. */
export function liveUrl(type: string, entry: any, locale: string, theme = storedTheme()) {
  if (!entry?.id || entry.archived) return null;
  const t = entry.translations?.find((t: any) => t.locale === locale);
  if (!t?.published) return null;
  const path = entryPath({ type, id: entry.id, slug: t.published.slug });
  return path === null ? null : siteUrl(WEB_URL, theme, locale, path);
}

/** "View on site" link for a live translation; renders nothing otherwise. */
export function ViewOnSite({
  type,
  entry,
  locale,
  label = '在網站上查看 ↗',
  className = 'text-link',
}: {
  type: string;
  entry: any;
  locale: string;
  label?: string;
  className?: string;
}) {
  const url = liveUrl(type, entry, locale);
  if (!url) return null;
  return (
    <a className={className} href={url} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}

/**
 * Save the draft (via `prepare`) and open its preview on the real page URL in a new tab.
 * The tab is opened before any request so popup blockers keep the user's click.
 */
export async function openPreview(
  type: string,
  locale: Locale,
  theme: string,
  prepare: () => Promise<{ entryId: string; slug: string }>,
) {
  const tab = window.open('', '_blank');
  try {
    const saved = await prepare();
    const r = await api(`admin/entries/${saved.entryId}/preview`, send('POST', { locale }));
    const token: string = r.data.token;
    const path = entryPath({ type, id: saved.entryId, slug: saved.slug });
    const url =
      path === null
        ? `${WEB_URL.replace(/\/+$/, '')}/preview?token=${encodeURIComponent(token)}&theme=${encodeURIComponent(theme)}`
        : siteUrl(WEB_URL, theme, locale, path, token);
    if (tab) {
      tab.opener = null;
      tab.location.replace(url);
    } else window.open(url, '_blank', 'noopener');
  } catch (e) {
    tab?.close();
    throw e;
  }
}
