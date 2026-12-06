import { redirect } from 'next/navigation';
import { entryPath, sitePath } from '@silver/contracts';
import { get, siteDefaultTheme } from '../../lib/api';
import { themes } from '../../lib/themes';
import { Shell, Pages, Detail } from '../../components/site';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: '內容草稿預覽',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};
/**
 * Legacy preview links: forward to the entry's real URL (`/{theme}/{locale}{path}?preview=…`).
 * Entries without a public page of their own (site settings, menu links) still render here.
 */
export default async function Preview({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; theme?: string }>;
}) {
  const { token, theme: requested } = await searchParams;
  const r = await get('preview?token=' + encodeURIComponent(token ?? ''));
  const theme = themes.some((t) => t.id === requested) ? requested! : await siteDefaultTheme();
  const path = entryPath({ type: r.data.type, id: r.data.id, slug: r.data.slug });
  if (path !== null) redirect(sitePath(theme, r.data.locale, path, token));
  const ctx = { theme, locale: r.data.locale, preview: token };
  return (
    <Shell
      {...ctx}
      alternatePath={null}
      edit={
        // Menu links are managed on their own screen rather than an entry form.
        r.data.type === 'navigation'
          ? { name: 'screen', screen: 'navigation' }
          : { name: 'entry', model: r.data.type, id: r.data.id, locale: r.data.locale }
      }
    >
      {r.data.type !== 'services' && r.data.page ? (
        <Pages page={r.data.page} {...ctx} />
      ) : (
        <Detail entry={r.data} {...ctx} />
      )}
    </Shell>
  );
}
