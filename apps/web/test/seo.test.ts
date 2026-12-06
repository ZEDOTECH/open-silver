import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalUrl,
  faqJsonLd,
  isIndexablePath,
  jsonLdString,
  languageUrls,
  pageDescription,
} from '../lib/seo';

test('canonical URLs and translations use the published locale and stable content ID', () => {
  process.env.SEO_SITE_URL = 'https://example.test';
  assert.equal(
    canonicalUrl('en', '/content/blog', 2),
    'https://example.test/studio/en/content/blog?page=2',
  );
  assert.deepEqual(
    languageUrls({
      id: '1',
      type: 'pages',
      translations: [
        { locale: 'zh-TW', slug: 'about' },
        { locale: 'en', slug: 'about-us' },
      ],
    }),
    {
      'zh-TW': 'https://example.test/studio/zh-TW/about',
      en: 'https://example.test/studio/en/about-us',
    },
  );
  assert.deepEqual(
    languageUrls({ id: '1', type: 'pages', translations: [{ locale: 'zh-TW', slug: 'home' }] }),
    { 'zh-TW': 'https://example.test/studio/zh-TW' },
  );
});

test('index allowlist excludes demo content while allowing real pages', () => {
  process.env.SEO_INDEX_PATHS = '/,/build-with-silver';
  assert.equal(isIndexablePath('/'), true);
  assert.equal(isIndexablePath('/build-with-silver'), true);
  assert.equal(isIndexablePath('/content/products'), false);
  delete process.env.SEO_INDEX_PATHS;
  assert.equal(isIndexablePath('/content/products'), true);
});

test('FAQ markup comes from visible blocks and escapes script delimiters', () => {
  const page = {
    schemaVersion: 1 as const,
    root: { props: {} },
    content: [
      {
        type: 'FAQ',
        props: { id: 'faq', items: [{ question: 'Question?', answer: '</script>answer' }] },
      },
    ],
  };
  const faq = faqJsonLd(page);
  assert.equal(faq?.mainEntity[0].acceptedAnswer.text, '</script>answer');
  assert.equal(jsonLdString(faq).includes('</script>'), false);
});

test('custom descriptions take precedence; generic seed descriptions use visible content', () => {
  const entry: any = {
    slug: 'home',
    data: { title: '首頁' },
    seo: { description: '了解 Brand 的首頁。' },
    page: { content: [{ type: 'ContactForm', props: { body: '網站服務及示範說明' } }] },
  };
  assert.equal(pageDescription(entry, 'Brand', 'zh-TW'), '網站服務及示範說明');
  entry.seo.description = '自訂描述';
  assert.equal(pageDescription(entry, 'Brand', 'zh-TW'), '自訂描述');
});
