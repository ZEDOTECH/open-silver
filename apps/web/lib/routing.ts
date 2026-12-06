import type { ContentDocument } from '@silver/contracts';
export function alternateContentPath(
  entry: Pick<ContentDocument, 'id' | 'type' | 'translations'>,
  locale: string,
): string | null {
  const targetLocale = locale === 'en' ? 'zh-TW' : 'en';
  const target = entry.translations?.find((t) => t.locale === targetLocale);
  if (!target) return null;
  if (entry.type === 'pages') return target.slug === 'home' ? '' : '/' + target.slug;
  return '/content/' + entry.type + '/' + entry.id;
}
