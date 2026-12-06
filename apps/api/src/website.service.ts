import { Inject, Injectable } from '@nestjs/common';
import { Database } from './database';
import { Field, localeSchema, publicFields } from './domain';
import { withStatus } from './content.service';

const englishNames: Record<string, string> = {
  news: 'Journal',
  services: 'Services',
  products: 'Products',
  blog_posts: 'Blog',
  news_categories: 'News categories',
  product_categories: 'Product categories',
};
export const modelName = (
  model: { key: string; name: string; nameEn?: string | null },
  locale: string,
) => (locale === 'en' ? model.nameEn || englishNames[model.key] || model.name : model.name);

@Injectable()
export class WebsiteService {
  private cache = new Map<string, { version: number; value: any }>();
  constructor(@Inject(Database) private db: Database) {}
  async initializeLegacyTargets() {
    await this.db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "SiteState" WHERE id = 'site' FOR UPDATE`;
        const links = await tx.translation.findMany({
          where: { entry: { model: { key: 'navigation' } } },
        });
        const legacy = links.filter(
          (t) => !(t.draft as any)?.navigation || (t.published && !(t.published as any).navigation),
        );
        if (!legacy.length) return;
        if (
          !(await tx.audit.findFirst({
            where: { action: 'navigation.reorder' },
            select: { id: true },
          }))
        ) {
          const active = await tx.entry.findMany({
            where: { model: { key: 'navigation' }, archived: false },
            select: { id: true },
          });
          const preferred = links
            .filter((t) => t.locale === 'zh-TW' && t.published)
            .sort(
              (a, b) =>
                (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0) ||
                a.id.localeCompare(b.id),
            );
          const ids = [
            ...new Set([...preferred.map((t) => t.entryId), ...active.map((e) => e.id)]),
          ];
          for (const [sortOrder, id] of ids.entries())
            if (active.some((e) => e.id === id))
              await tx.entry.update({ where: { id }, data: { sortOrder } });
        }
        const pages = await tx.translation.findMany({
          where: { entry: { model: { key: 'pages' } } },
        });
        const histories = await tx.revision.findMany({
          where: { translationId: { in: pages.map((t) => t.id) } },
          orderBy: { revision: 'asc' },
        });
        const lookup = new Map<string, string>();
        const path = (slug: string) => (slug === 'home' ? '/' : '/' + slug);
        for (const h of histories) {
          const page = pages.find((p) => p.id === h.translationId);
          if (page && !lookup.has(page.locale + ':' + path((h.payload as any).slug)))
            lookup.set(page.locale + ':' + path((h.payload as any).slug), page.entryId);
        }
        for (const page of pages)
          for (const snapshot of [page.draft, page.published])
            if (snapshot)
              lookup.set(page.locale + ':' + path((snapshot as any).slug), page.entryId);
        function upgrade(snapshot: any, locale: string) {
          if (!snapshot || snapshot.navigation) return snapshot;
          const url = String(snapshot.data?.url ?? '');
          const pageId = lookup.get(locale + ':' + url);
          const collection = url.match(/^\/content\/([a-z][a-z0-9_]*)\/?$/);
          return {
            ...snapshot,
            navigation: pageId
              ? { kind: 'page', pageId }
              : collection
                ? { kind: 'collection', model: collection[1] }
                : { kind: 'external', url },
          };
        }
        for (const t of legacy) {
          const draft = upgrade(t.draft, t.locale),
            published = upgrade(t.published, t.locale);
          const updated = await tx.translation.update({
            where: { id: t.id },
            data: { draft, ...(published ? { published } : {}), revision: { increment: 1 } },
          });
          await tx.revision.create({
            data: {
              translationId: t.id,
              revision: updated.revision,
              payload: draft,
              actorId: 'system:navigation-upgrade',
            },
          });
        }
        await tx.siteState.update({ where: { id: 'site' }, data: { version: { increment: 1 } } });
      },
      { timeout: 60000 },
    );
  }
  async structure(locale: string, expectedVersion?: string) {
    localeSchema.parse(locale);
    const state = await this.db.siteState.findUnique({ where: { id: 'site' } });
    const version = state?.version ?? 1;
    if (expectedVersion === String(version)) return { data: { version, unchanged: true } };
    const cached = this.cache.get(locale);
    if (cached?.version === version) return { data: cached.value };
    // Fetch snapshots only after a version change; never send page bodies in the structure API.
    const [models, pageEntries, navEntries, redirects] = await Promise.all([
      this.db.contentModel.findMany({ orderBy: { createdAt: 'asc' } }),
      this.db.entry.findMany({
        where: { model: { key: 'pages' } },
        include: { model: true, translations: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      }),
      this.db.entry.findMany({
        where: { model: { key: 'navigation' }, archived: false },
        include: { model: true, translations: { where: { locale } } },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      }),
      this.db.pageRedirect.findMany({ where: { locale } }),
    ]);
    const pathFor = (slug: string) => (slug === 'home' ? '/' : '/' + slug);
    const pages = pageEntries.flatMap((entry) => {
      if (entry.archived) return [];
      const t = entry.translations.find((t) => t.locale === locale && t.published);
      if (!t) return [];
      const p = t.published as any;
      const data = publicFields(entry.model.fields as Field[], p.data);
      return [
        {
          id: entry.id,
          title: String(data.title ?? p.slug),
          slug: p.slug,
          url: pathFor(p.slug),
          translations: entry.translations
            .filter((x) => x.published)
            .map((x) => ({ locale: x.locale, url: pathFor((x.published as any).slug) })),
        },
      ];
    });
    const byId = new Map(pages.map((p) => [p.id, p]));
    const legacyTargets = new Map<string, string>();
    for (const entry of pageEntries)
      for (const t of entry.translations.filter((t) => t.locale === locale)) {
        for (const snapshot of [t.draft, t.published])
          if (snapshot) legacyTargets.set(pathFor((snapshot as any).slug), entry.id);
      }
    for (const alias of redirects) legacyTargets.set(pathFor(alias.path), alias.entryId);
    const legacyUrls = navEntries
      .flatMap((entry) =>
        entry.translations.flatMap((t) =>
          t.published && !(t.published as any).navigation ? [(t.published as any).data.url] : [],
        ),
      )
      .filter((url): url is string => typeof url === 'string' && url.startsWith('/'));
    if (legacyUrls.length) {
      const translations = pageEntries.flatMap((e) =>
        e.translations.filter((t) => t.locale === locale).map((t) => ({ ...t, pageId: e.id })),
      );
      const histories = await this.db.revision.findMany({
        where: {
          translationId: { in: translations.map((t) => t.id) },
          OR: legacyUrls.map((url) => ({
            payload: { path: ['slug'], equals: url === '/' ? 'home' : url.slice(1) },
          })),
        },
      });
      for (const h of histories) {
        const target = translations.find((t) => t.id === h.translationId);
        if (target && !legacyTargets.has(pathFor((h.payload as any).slug)))
          legacyTargets.set(pathFor((h.payload as any).slug), target.pageId);
      }
    }
    const navigation = navEntries.flatMap((entry) => {
      const t = entry.translations[0];
      if (!t?.published) return [];
      const p = t.published as any;
      const data = publicFields(entry.model.fields as Field[], p.data);
      let target = p.navigation;
      if (!target) {
        const id = legacyTargets.get(String(data.url));
        const match = String(data.url ?? '').match(/^\/content\/([a-z][a-z0-9_]*)\/?$/);
        target = id
          ? { kind: 'page', pageId: id }
          : match
            ? { kind: 'collection', model: match[1] }
            : { kind: 'external', url: data.url };
      }
      let url = String(target.url ?? '');
      if (target.kind === 'page') {
        const page = byId.get(target.pageId);
        if (!page) return [];
        url = page.url;
      }
      if (target.kind === 'collection') {
        if (
          !models.some(
            (m) =>
              m.key === target.model && !m.singleton && !['pages', 'navigation'].includes(m.key),
          )
        )
          return [];
        url = '/content/' + target.model;
      }
      if (!url) return [];
      return [{ id: entry.id, title: String(data.title ?? ''), url, target }];
    });
    // Legacy page order still applies until the operator explicitly orders the whole menu.
    // A complete menu order, saved through admin/navigation/order, becomes the single authority.
    const menuOrdered = await this.db.audit.findFirst({
      where: { action: 'navigation.reorder' },
      select: { id: true },
    });
    if (!menuOrdered) {
      const pageLinks = navigation
        .filter((n) => n.target.kind === 'page')
        .sort(
          (a, b) =>
            pages.findIndex((p) => p.id === a.target.pageId) -
            pages.findIndex((p) => p.id === b.target.pageId),
        );
      let index = 0;
      navigation.forEach((n, i) => {
        if (n.target.kind === 'page') navigation[i] = pageLinks[index++];
      });
    }
    const value = {
      version,
      navigation,
      pages,
      collections: models
        .filter((m) => !m.singleton && !['pages', 'navigation'].includes(m.key))
        .map((m) => ({ key: m.key, name: modelName(m, locale), url: '/content/' + m.key })),
    };
    this.cache.set(locale, { version, value });
    return { data: value };
  }
  async adminStructure() {
    const [entries, models, nav, ordered] = await Promise.all([
      this.db.entry.findMany({
        where: { model: { key: 'pages' }, archived: false },
        include: { translations: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      }),
      this.db.contentModel.findMany({ where: { singleton: false }, orderBy: { createdAt: 'asc' } }),
      this.structure('zh-TW'),
      this.db.audit.findFirst({ where: { action: 'navigation.reorder' }, select: { id: true } }),
    ]);
    return {
      data: {
        pages: entries.map(withStatus),
        collections: models.filter((m) => !['pages', 'navigation'].includes(m.key)),
        navigation: nav.data.navigation,
        navigationOrdered: Boolean(ordered),
      },
    };
  }
}
