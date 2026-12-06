/**
 * Admin (content studio) URLs, shared by the admin router and the public site's "edit this page"
 * link. Framework-agnostic: plain strings only.
 *
 * Paths are relative to the admin base (`/` in development, `/admin/` behind the Docker proxy):
 * - `/` dashboard; `/structure`, `/layout` (shared header and footer), `/media`, `/navigation`,
 *   `/inquiries`, `/users`, `/account`, `/models`, `/audit` — the other screens
 * - `/content/{model}` — entry list (`?search=…&page=2&archived=1`); `/site` for the site settings
 * - `/content/{model}/new` and `/content/{model}/{id}` — entry form (`?locale=zh-TW|en`, plus
 *   `&editor=1` while the page editor is open)
 */
import type { Locale, Role } from './index';

export const ADMIN_SCREENS = [
  'dashboard',
  'structure',
  'layout',
  'media',
  'navigation',
  'inquiries',
  'users',
  'account',
  'models',
  'audit',
] as const;
export type AdminScreen = (typeof ADMIN_SCREENS)[number];

export type AdminRoute =
  | { name: 'screen'; screen: AdminScreen }
  | { name: 'list'; model: string; search?: string; page?: number; archived?: boolean }
  /** `id: null` is a new, not yet saved entry. */
  | { name: 'entry'; model: string; id: string | null; locale: Locale; editor?: boolean }
  | { name: 'notFound'; path: string };

/** Model whose list lives at a short path of its own. */
const SHORT_LIST_PATHS: Record<string, string> = { site: '/site' };

const trimBase = (base: string) => base.replace(/\/+$/, '');

/** Admin URL for a route; `base` may be a path (`/admin/`) or an absolute origin. */
export function formatAdminRoute(route: AdminRoute, base = '/'): string {
  const prefix = trimBase(base);
  const query = new URLSearchParams();
  let path: string;
  switch (route.name) {
    case 'screen':
      path = route.screen === 'dashboard' ? '/' : '/' + route.screen;
      break;
    case 'list':
      path = SHORT_LIST_PATHS[route.model] ?? '/content/' + encodeURIComponent(route.model);
      if (route.search) query.set('search', route.search);
      if (route.page && route.page > 1) query.set('page', String(route.page));
      if (route.archived) query.set('archived', '1');
      break;
    case 'entry':
      path =
        '/content/' +
        encodeURIComponent(route.model) +
        '/' +
        (route.id === null ? 'new' : encodeURIComponent(route.id));
      query.set('locale', route.locale);
      if (route.editor) query.set('editor', '1');
      break;
    case 'notFound':
      path = route.path.startsWith('/') ? route.path : '/' + route.path;
      break;
  }
  const search = query.toString();
  return prefix + path + (search ? '?' + search : '');
}

/** Parse a location (`pathname + search`) under the admin base path into a route. */
export function parseAdminRoute(location: string, base = '/'): AdminRoute {
  const queryAt = location.indexOf('?');
  let path = queryAt < 0 ? location : location.slice(0, queryAt);
  const query = new URLSearchParams(queryAt < 0 ? '' : location.slice(queryAt + 1));
  const prefix = trimBase(base);
  if (prefix && (path === prefix || path.startsWith(prefix + '/')))
    path = path.slice(prefix.length);
  const notFound: AdminRoute = { name: 'notFound', path: path || '/' };
  let segments: string[];
  try {
    segments = path
      .split('/')
      .filter(Boolean)
      .map((segment) => decodeURIComponent(segment));
  } catch {
    return notFound;
  }
  if (!segments.length) return { name: 'screen', screen: 'dashboard' };
  const [first, model, id, ...rest] = segments;
  if (segments.length === 1) {
    if (first === 'site') return listRoute('site', query);
    if (first !== 'dashboard' && (ADMIN_SCREENS as readonly string[]).includes(first))
      return { name: 'screen', screen: first as AdminScreen };
    return notFound;
  }
  if (first !== 'content' || rest.length) return notFound;
  if (id === undefined) return listRoute(model, query);
  return {
    name: 'entry',
    model,
    id: id === 'new' ? null : id,
    locale: query.get('locale') === 'en' ? 'en' : 'zh-TW',
    ...(query.get('editor') === '1' ? { editor: true } : {}),
  };
}

function listRoute(model: string, query: URLSearchParams): AdminRoute {
  const page = Number(query.get('page'));
  return {
    name: 'list',
    model,
    ...(query.get('search') ? { search: query.get('search')! } : {}),
    ...(Number.isSafeInteger(page) && page > 1 ? { page } : {}),
    ...(query.get('archived') === '1' ? { archived: true } : {}),
  };
}

/**
 * Whether moving between two routes leaves the form being edited (and so must ask before
 * discarding unsaved changes). Opening or closing the page editor of the same entry and locale,
 * or paging/searching the same list, keeps it.
 */
export function adminRouteLeavesForm(from: AdminRoute, to: AdminRoute): boolean {
  if (from.name === 'entry' && to.name === 'entry')
    return from.model !== to.model || from.id !== to.id || from.locale !== to.locale;
  if (from.name === 'list' && to.name === 'list') return from.model !== to.model;
  if (from.name === 'screen' && to.name === 'screen') return from.screen !== to.screen;
  return true;
}

/** Model a content route works on, if any. */
export const adminRouteModel = (route: AdminRoute) =>
  route.name === 'list' || route.name === 'entry' ? route.model : null;

/** Whether a role may open a route (mirrors the API's own checks; the API stays authoritative). */
export function adminRouteAllowed(route: AdminRoute, role: Role | string): boolean {
  if (route.name === 'screen') {
    if (route.screen === 'models' || route.screen === 'audit') return role === 'BUILDER';
    if (route.screen === 'users' || route.screen === 'inquiries') return role !== 'EDITOR';
    // `layout` edits the site settings; EDITOR may open it read-only (the API refuses the writes).
    return true;
  }
  if (adminRouteModel(route) === 'site') return role !== 'EDITOR';
  return true;
}
