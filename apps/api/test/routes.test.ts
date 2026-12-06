import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  collectionPath,
  entryPath,
  publishStatus,
  sitePath,
  siteUrl,
} from '../../../packages/contracts/src/index';

test('entry paths follow the public site routing', () => {
  assert.equal(entryPath({ type: 'pages', id: 'p1', slug: 'home' }), '');
  assert.equal(entryPath({ type: 'pages', id: 'p1', slug: 'about' }), '/about');
  assert.equal(entryPath({ type: 'pages', id: 'p1', slug: 'about/team' }), '/about/team');
  assert.equal(entryPath({ type: 'pages', id: 'p1', slug: '' }), null);
  assert.equal(
    entryPath({ type: 'blog_posts', id: 'stable-id', slug: 'english-post' }),
    '/content/blog_posts/stable-id',
  );
  assert.equal(entryPath({ type: 'services', id: 's1' }), '/content/services/s1');
  assert.equal(entryPath({ type: 'site', id: 'x', slug: 'site' }), null);
  assert.equal(entryPath({ type: 'navigation', id: 'x', slug: 'menu' }), null);
  assert.equal(collectionPath('news'), '/content/news');
});

test('site URLs carry theme, locale, encoded path and an optional preview token', () => {
  assert.equal(sitePath('studio', 'zh-TW', ''), '/studio/zh-TW');
  assert.equal(sitePath('graphite', 'en', '/about/team'), '/graphite/en/about/team');
  assert.equal(
    sitePath('studio', 'zh-TW', '/關於我們'),
    '/studio/zh-TW/' + encodeURIComponent('關於我們'),
  );
  assert.equal(sitePath('signal', 'en', '', 'a.b+c/='), '/signal/en?preview=a.b%2Bc%2F%3D');
  assert.equal(
    siteUrl('http://localhost:3000/', 'editorial', 'en', '/content/news/n1', 'tok'),
    'http://localhost:3000/editorial/en/content/news/n1?preview=tok',
  );
  // Same-origin deployments configure the web URL as "/".
  assert.equal(siteUrl('/', 'studio', 'zh-TW', '/about'), '/studio/zh-TW/about');
});

test('publication status distinguishes unpublished changes and archived entries', () => {
  assert.equal(publishStatus({ published: false }), 'draft');
  assert.equal(publishStatus({ published: true }), 'published');
  assert.equal(publishStatus({ published: true, hasUnpublishedChanges: true }), 'changed');
  assert.equal(publishStatus({ archived: true, published: true }), 'archived');
});
