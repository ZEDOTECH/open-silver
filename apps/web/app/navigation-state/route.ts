import { loadNavigation } from '../../lib/navigation';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const locale = new URL(request.url).searchParams.get('locale') ?? 'zh-TW';
  if (!['zh-TW', 'en'].includes(locale))
    return Response.json({ error: '不支援的語言' }, { status: 400 });
  try {
    const structure = await loadNavigation(
      locale,
      new URL(request.url).searchParams.get('version') ?? undefined,
    );
    if (structure.unchanged)
      return new Response(null, { status: 304, headers: { 'Cache-Control': 'no-store' } });
    return Response.json(
      { data: structure.navigation, version: structure.version },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch {
    return Response.json(
      { error: '選單目前無法取得' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
