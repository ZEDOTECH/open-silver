import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  adminRouteAllowed,
  adminRouteLeavesForm,
  formatAdminRoute,
  parseAdminRoute,
  type AdminRoute,
} from '../../../packages/contracts/src/index';

test('admin screens map to short paths under the base', () => {
  assert.deepEqual(parseAdminRoute('/'), { name: 'screen', screen: 'dashboard' });
  assert.deepEqual(parseAdminRoute(''), { name: 'screen', screen: 'dashboard' });
  assert.deepEqual(parseAdminRoute('/media'), { name: 'screen', screen: 'media' });
  assert.deepEqual(parseAdminRoute('/audit/'), { name: 'screen', screen: 'audit' });
  assert.equal(formatAdminRoute({ name: 'screen', screen: 'dashboard' }), '/');
  assert.equal(formatAdminRoute({ name: 'screen', screen: 'structure' }), '/structure');
  assert.deepEqual(parseAdminRoute('/layout'), { name: 'screen', screen: 'layout' });
  assert.equal(formatAdminRoute({ name: 'screen', screen: 'layout' }, '/admin/'), '/admin/layout');
  // Production serves the admin under /admin/.
  assert.deepEqual(parseAdminRoute('/admin/', '/admin/'), { name: 'screen', screen: 'dashboard' });
  assert.deepEqual(parseAdminRoute('/admin', '/admin/'), { name: 'screen', screen: 'dashboard' });
  assert.deepEqual(parseAdminRoute('/admin/users', '/admin'), { name: 'screen', screen: 'users' });
  assert.equal(formatAdminRoute({ name: 'screen', screen: 'dashboard' }, '/admin/'), '/admin/');
  assert.equal(
    formatAdminRoute({ name: 'screen', screen: 'account' }, '/admin/'),
    '/admin/account',
  );
  // A path that merely starts with the base name is not under it.
  assert.equal(parseAdminRoute('/administrators', '/admin/').name, 'notFound');
});

test('content lists keep search, page and archive view in the query', () => {
  assert.deepEqual(parseAdminRoute('/content/products'), { name: 'list', model: 'products' });
  assert.deepEqual(parseAdminRoute('/content/products?search=%E7%87%88&page=3&archived=1'), {
    name: 'list',
    model: 'products',
    search: '燈',
    page: 3,
    archived: true,
  });
  assert.deepEqual(parseAdminRoute('/content/products?page=0'), {
    name: 'list',
    model: 'products',
  });
  assert.deepEqual(parseAdminRoute('/content/products?page=abc'), {
    name: 'list',
    model: 'products',
  });
  assert.equal(
    formatAdminRoute({ name: 'list', model: 'products', search: 'a b', page: 2, archived: true }),
    '/content/products?search=a+b&page=2&archived=1',
  );
  assert.equal(formatAdminRoute({ name: 'list', model: 'products', page: 1 }), '/content/products');
  // Site settings have a short path of their own; the long form still parses.
  assert.equal(formatAdminRoute({ name: 'list', model: 'site' }), '/site');
  assert.deepEqual(parseAdminRoute('/site'), { name: 'list', model: 'site' });
  assert.deepEqual(parseAdminRoute('/content/site'), { name: 'list', model: 'site' });
});

test('entry routes carry locale and the page editor flag', () => {
  assert.deepEqual(parseAdminRoute('/content/pages/abc?locale=en&editor=1'), {
    name: 'entry',
    model: 'pages',
    id: 'abc',
    locale: 'en',
    editor: true,
  });
  assert.deepEqual(parseAdminRoute('/content/news/new'), {
    name: 'entry',
    model: 'news',
    id: null,
    locale: 'zh-TW',
  });
  // Unknown locales fall back to the default language.
  assert.deepEqual(parseAdminRoute('/content/news/x?locale=fr&editor=yes'), {
    name: 'entry',
    model: 'news',
    id: 'x',
    locale: 'zh-TW',
  });
  assert.equal(
    formatAdminRoute({ name: 'entry', model: 'pages', id: 'abc', locale: 'en', editor: true }),
    '/content/pages/abc?locale=en&editor=1',
  );
  assert.equal(
    formatAdminRoute({ name: 'entry', model: 'news', id: null, locale: 'zh-TW' }, '/admin/'),
    '/admin/content/news/new?locale=zh-TW',
  );
  // The public site builds deep links on an absolute admin origin.
  assert.equal(
    formatAdminRoute(
      { name: 'entry', model: 'pages', id: 'p1', locale: 'zh-TW', editor: true },
      'http://localhost:5173',
    ),
    'http://localhost:5173/content/pages/p1?locale=zh-TW&editor=1',
  );
  assert.equal(
    formatAdminRoute({ name: 'entry', model: 'a/b', id: '1 2', locale: 'en' }),
    '/content/a%2Fb/1%202?locale=en',
  );
});

test('every route survives a format/parse round trip', () => {
  const routes: AdminRoute[] = [
    { name: 'screen', screen: 'dashboard' },
    { name: 'screen', screen: 'navigation' },
    { name: 'screen', screen: 'layout' },
    { name: 'list', model: 'site' },
    { name: 'list', model: 'blog_posts', search: '新品 100%', page: 4 },
    { name: 'entry', model: 'pages', id: 'x-1', locale: 'en', editor: true },
    { name: 'entry', model: 'services', id: null, locale: 'zh-TW' },
  ];
  for (const base of ['/', '/admin/'])
    for (const route of routes)
      assert.deepEqual(parseAdminRoute(formatAdminRoute(route, base), base), route);
});

test('unknown or malformed paths are reported as not found', () => {
  assert.deepEqual(parseAdminRoute('/nope'), { name: 'notFound', path: '/nope' });
  assert.equal(parseAdminRoute('/dashboard').name, 'notFound');
  assert.equal(parseAdminRoute('/content/pages/a/b').name, 'notFound');
  assert.equal(parseAdminRoute('/media/extra').name, 'notFound');
  assert.equal(parseAdminRoute('/content/%E0%A4%A').name, 'notFound');
});

test('only leaving the edited entry or screen needs the unsaved-changes guard', () => {
  const entry: AdminRoute = { name: 'entry', model: 'pages', id: 'a', locale: 'zh-TW' };
  assert.equal(adminRouteLeavesForm(entry, { ...entry, editor: true }), false);
  assert.equal(adminRouteLeavesForm({ ...entry, editor: true }, entry), false);
  assert.equal(adminRouteLeavesForm(entry, { ...entry, locale: 'en' }), true);
  assert.equal(adminRouteLeavesForm(entry, { ...entry, id: 'b' }), true);
  assert.equal(adminRouteLeavesForm(entry, { name: 'list', model: 'pages' }), true);
  assert.equal(
    adminRouteLeavesForm(
      { name: 'list', model: 'pages' },
      { name: 'list', model: 'pages', page: 2 },
    ),
    false,
  );
  assert.equal(
    adminRouteLeavesForm(
      { name: 'screen', screen: 'models' },
      { name: 'screen', screen: 'models' },
    ),
    false,
  );
  assert.equal(
    adminRouteLeavesForm({ name: 'screen', screen: 'models' }, { name: 'screen', screen: 'media' }),
    true,
  );
});

test('role-restricted routes mirror the API permissions', () => {
  const models: AdminRoute = { name: 'screen', screen: 'models' };
  const users: AdminRoute = { name: 'screen', screen: 'users' };
  const site: AdminRoute = { name: 'entry', model: 'site', id: 's', locale: 'zh-TW' };
  assert.equal(adminRouteAllowed(models, 'BUILDER'), true);
  assert.equal(adminRouteAllowed(models, 'ADMIN'), false);
  assert.equal(adminRouteAllowed({ name: 'screen', screen: 'audit' }, 'EDITOR'), false);
  assert.equal(adminRouteAllowed(users, 'ADMIN'), true);
  assert.equal(adminRouteAllowed(users, 'EDITOR'), false);
  assert.equal(adminRouteAllowed({ name: 'screen', screen: 'inquiries' }, 'EDITOR'), false);
  assert.equal(adminRouteAllowed(site, 'EDITOR'), false);
  assert.equal(adminRouteAllowed({ name: 'list', model: 'site' }, 'ADMIN'), true);
  assert.equal(adminRouteAllowed({ name: 'list', model: 'pages' }, 'EDITOR'), true);
  assert.equal(adminRouteAllowed({ name: 'screen', screen: 'navigation' }, 'EDITOR'), true);
  // The shared header/footer screen opens read-only for EDITOR (writes stay refused by the API).
  assert.equal(adminRouteAllowed({ name: 'screen', screen: 'layout' }, 'EDITOR'), true);
});
