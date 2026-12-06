import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alternateContentPath } from '../lib/routing';
test('page language switching resolves the translated slug for the same content ID', () => {
  assert.equal(
    alternateContentPath(
      {
        id: 'same-page',
        type: 'pages',
        translations: [
          { locale: 'zh-TW', slug: '關於我們' },
          { locale: 'en', slug: 'about-us' },
        ],
      },
      'zh-TW',
    ),
    '/about-us',
  );
  assert.equal(
    alternateContentPath(
      { id: 'same-page', type: 'pages', translations: [{ locale: 'zh-TW', slug: 'home' }] },
      'en',
    ),
    '',
  );
});
test('missing translations have no alternate page path', () => {
  assert.equal(
    alternateContentPath(
      { id: 'only-chinese', type: 'pages', translations: [{ locale: 'zh-TW', slug: 'blog' }] },
      'zh-TW',
    ),
    null,
  );
});
test('article language switching retains the stable content detail ID', () => {
  assert.equal(
    alternateContentPath(
      {
        id: 'stable-post',
        type: 'blog_posts',
        translations: [{ locale: 'en', slug: 'english-post' }],
      },
      'zh-TW',
    ),
    '/content/blog_posts/stable-post',
  );
});
