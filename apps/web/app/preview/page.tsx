import { get } from '../../lib/api';
import { Shell, Pages, Detail } from '../../components/site';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: '內容草稿預覽',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};
export default async function Preview({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const r = await get('preview?token=' + encodeURIComponent(token ?? ''));
  const ctx = { theme: 'studio', locale: r.data.locale, preview: token };
  return (
    <Shell {...ctx} alternatePath={null}>
      {r.data.type !== 'services' && r.data.page ? (
        <Pages page={r.data.page} {...ctx} />
      ) : (
        <Detail entry={r.data} {...ctx} />
      )}
    </Shell>
  );
}
