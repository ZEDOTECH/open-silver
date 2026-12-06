import { entryPath, type ContentDocument } from '@silver/contracts';
/** Path of the same entry in the other language (shared routing rules: @silver/contracts entryPath). */
export function alternateContentPath(
  entry: Pick<ContentDocument, 'id' | 'type' | 'translations'>,
  locale: string,
): string | null {
  const targetLocale = locale === 'en' ? 'zh-TW' : 'en';
  const target = entry.translations?.find((t) => t.locale === targetLocale);
  if (!target) return null;
  return entryPath({ type: entry.type, id: entry.id, slug: target.slug });
}
/** Query suffix carrying a draft preview token to the API (empty without a token). */
export const previewQuery = (token?: string) =>
  token ? '&preview=' + encodeURIComponent(token) : '';
