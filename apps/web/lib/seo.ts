import type { ContentDocument, PageBlock, PageDocument } from '@silver/contracts';

export const seoOrigin = () => {
  const url = new URL(
    process.env.SEO_SITE_URL || process.env.PUBLIC_API_URL || 'http://localhost:3000',
  );
  return url.origin;
};
export const canonicalUrl = (locale: string, path = '', page = 1) =>
  `${seoOrigin()}/studio/${locale}${path}${page > 1 ? `?page=${page}` : ''}`;

// An optional deployment-specific allowlist keeps demo-only content out of search results.
export function isIndexablePath(path: string) {
  const configured = process.env.SEO_INDEX_PATHS;
  if (!configured) return true;
  return configured
    .split(',')
    .map((item) => item.trim())
    .includes(path || '/');
}

// Replace the seed's generic placeholders with text already visible on the page.
export function pageDescription(entry: ContentDocument, company: string, locale: string) {
  const description = entry.seo?.description?.trim();
  const title = String(entry.data?.title ?? '');
  const placeholder =
    locale === 'en' ? `Explore ${title} with ${company}.` : `了解 ${company} 的${title}。`;
  if (description && description !== placeholder) return description;
  const blocks = entry.page?.content ?? [];
  const preferred =
    entry.slug === 'home'
      ? blocks.find((block) => block.type === 'ContactForm')
      : blocks.find((block) => block.type === 'Hero');
  return typeof preferred?.props.body === 'string' && preferred.props.body.trim()
    ? preferred.props.body.trim()
    : description;
}

export function languageUrls(entry: Pick<ContentDocument, 'id' | 'type' | 'translations'>) {
  const result: Record<string, string> = {};
  for (const translation of entry.translations ?? []) {
    if (!['zh-TW', 'en'].includes(translation.locale)) continue;
    const path =
      entry.type === 'pages'
        ? translation.slug === 'home'
          ? ''
          : '/' + translation.slug
        : `/content/${encodeURIComponent(entry.type)}/${encodeURIComponent(entry.id)}`;
    result[translation.locale] = canonicalUrl(translation.locale, path);
  }
  return result;
}

export function faqJsonLd(page: PageDocument | null | undefined) {
  const blocks: PageBlock[] = [];
  const collect = (items: PageBlock[]) => {
    for (const block of items) {
      blocks.push(block);
      if (block.type === 'Columns') {
        for (const side of [block.props.left, block.props.right])
          if (Array.isArray(side)) collect(side as PageBlock[]);
      }
    }
  };
  collect(page?.content ?? []);
  const questions = blocks
    .filter((b) => b.type === 'FAQ')
    .flatMap((b) => (Array.isArray(b.props.items) ? b.props.items : []))
    .filter(
      (item): item is { question: string; answer: string } =>
        !!item &&
        typeof item.question === 'string' &&
        !!item.question.trim() &&
        typeof item.answer === 'string' &&
        !!item.answer.trim(),
    )
    .map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    }));
  return questions.length
    ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: questions }
    : null;
}

export const jsonLdString = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
