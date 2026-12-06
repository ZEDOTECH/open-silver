/**
 * Public site routing shared by the web app (rendering, language links) and the admin (preview and
 * "view on site" links). Framework-agnostic: plain strings only.
 *
 * Site URLs look like `/{theme}/{locale}{path}`, where path is:
 * - pages: `/{slug}` (`''` for the home page, whose slug is `home`)
 * - other content models: `/content/{model}/{entryId}` (detail pages are addressed by stable ID)
 * - collections: `/content/{model}`
 */

/** Content models that have no public page of their own. */
export const UNROUTABLE_MODELS = ['site', 'navigation'] as const;

/** Public path of an entry (without theme/locale prefix), or null when it has no public page. */
export function entryPath(entry: {
  type: string;
  id: string;
  slug?: string | null;
}): string | null {
  if ((UNROUTABLE_MODELS as readonly string[]).includes(entry.type)) return null;
  if (entry.type === 'pages') {
    if (!entry.slug) return null;
    return entry.slug === 'home' ? '' : '/' + entry.slug;
  }
  if (!entry.id) return null;
  return '/content/' + entry.type + '/' + entry.id;
}

/** Public path of a content model's listing page. */
export const collectionPath = (model: string) => '/content/' + model;

/** Percent-encode each segment of a site path, keeping the slashes. */
export const encodeSitePath = (path: string) =>
  path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

/** Theme/locale-prefixed site path, optionally carrying a draft preview token. */
export function sitePath(theme: string, locale: string, path: string, preview?: string | null) {
  return (
    `/${encodeURIComponent(theme)}/${encodeURIComponent(locale)}${encodeSitePath(path)}` +
    (preview ? '?preview=' + encodeURIComponent(preview) : '')
  );
}

/** Absolute site URL on the given web origin. */
export function siteUrl(
  base: string,
  theme: string,
  locale: string,
  path: string,
  preview?: string | null,
) {
  return base.replace(/\/+$/, '') + sitePath(theme, locale, path, preview);
}

/**
 * Publication state of one translation. `changed` means the language is live but its draft has
 * edits that are not published yet; `archived` applies to the whole entry.
 */
export type PublishStatus = 'draft' | 'published' | 'changed' | 'archived';
export function publishStatus(input: {
  archived?: boolean;
  published: boolean;
  hasUnpublishedChanges?: boolean;
}): PublishStatus {
  if (input.archived) return 'archived';
  if (!input.published) return 'draft';
  return input.hasUnpublishedChanges ? 'changed' : 'published';
}
/** Admin wording for each publication state (shared so every screen says the same thing). */
export const PUBLISH_STATUS_LABELS: Record<PublishStatus, string> = {
  draft: '草稿（未發布）',
  published: '已發布',
  changed: '已發布・有未發布修改',
  archived: '已封存',
};

/** Lifetime of a draft preview link. */
export const PREVIEW_TTL_SECONDS = 30 * 60;
