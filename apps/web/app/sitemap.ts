import type { MetadataRoute } from 'next';
import { get } from '../lib/api';
import { canonicalUrl, isIndexablePath } from '../lib/seo';

export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const urls = new Set<string>();
  for (const locale of ['zh-TW', 'en']) {
    const { data: structure } = await get(`site/structure?locale=${locale}`);
    for (const page of structure.pages)
      if (isIndexablePath(page.url))
        urls.add(canonicalUrl(locale, page.url === '/' ? '' : page.url));
    for (const collection of structure.collections) {
      if (isIndexablePath(collection.url)) urls.add(canonicalUrl(locale, collection.url));
      if (
        process.env.SEO_INDEX_PATHS &&
        !process.env.SEO_INDEX_PATHS.split(',').some((path) =>
          path.trim().startsWith(collection.url + '/'),
        )
      )
        continue;
      let page = 1;
      let total = 0;
      let seen = 0;
      do {
        const result = await get(
          `content/${encodeURIComponent(collection.key)}?locale=${locale}&pageSize=100&page=${page}`,
        );
        total = result.meta.total;
        for (const entry of result.data) {
          const path = `/content/${collection.key}/${entry.id}`;
          if (isIndexablePath(path))
            urls.add(
              canonicalUrl(
                locale,
                `/content/${encodeURIComponent(collection.key)}/${encodeURIComponent(entry.id)}`,
              ),
            );
        }
        seen += result.data.length;
        if (!result.data.length && seen < total)
          throw new Error('Incomplete sitemap content listing');
        page++;
      } while (seen < total);
    }
  }
  return Array.from(urls, (url) => ({ url }));
}
