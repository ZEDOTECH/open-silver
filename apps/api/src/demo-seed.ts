import { readFile, mkdir, writeFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Database } from './database';
import { ContentService } from './content.service';
import { settings } from './config';
import { demoItems, illustrationNames, blogModel } from './demo-content';
import { modelSchema } from './domain';

// Called only for an empty website by normal seed, or by the explicit local updater.
export async function populateDemo(db: Database, actorId: string, updateExisting = false) {
  const service = new ContentService(db);
  const changes: string[] = [];
  if (!(await db.contentModel.findUnique({ where: { key: 'blog_posts' } })))
    await service.saveModel(
      { definition: modelSchema.parse(blogModel), expectedVersion: 0 },
      actorId,
    );
  const media: Record<string, string> = {};
  await mkdir(settings.uploads, { recursive: true });
  for (const name of illustrationNames) {
    const storageKey = `silver-demo-v1-${name}.png`;
    const bytes = await readFile(resolve(__dirname, '../assets/demo', `${name}.png`));
    const existing = await db.media.findUnique({ where: { storageKey } });
    if (existing?.archived) throw new Error(`Demo illustration is archived: ${name}`);
    const target = resolve(settings.uploads, storageKey);
    try {
      await access(target);
      if (!(await readFile(target)).equals(bytes))
        throw new Error(`Refusing to overwrite different media: ${name}`);
    } catch (error: any) {
      if (error.code !== 'ENOENT') throw error;
      await writeFile(target, bytes, { flag: 'wx' });
    }
    const record =
      existing ??
      (await db.media.create({
        data: {
          storageKey,
          filename: `${name}-demo-illustration.png`,
          mime: 'image/png',
          size: bytes.length,
          alt: `${name} 家具原創示意圖，非商品照片 / Original furniture demo illustration, not a product photograph`,
        },
      }));
    media[name] = record.id;
  }
  function mergePage(previous: any, next: any, slug: string) {
    if (!previous) return next;
    const ids = new Set(next.content.map((b: any) => b.props.id));
    const extras = previous.content.filter(
      (b: any) =>
        !ids.has(b.props.id) &&
        !(slug === 'blog' && b.type === 'ContentList' && b.props.model === 'products'),
    );
    const content = next.content.map((b: any) => {
      const old = previous.content.find((x: any) => x.props.id === b.props.id && x.type === b.type);
      return old ? { ...b, props: { ...old.props, ...b.props } } : b;
    });
    const contact = content.findIndex((b: any) => b.type === 'ContactForm');
    content.splice(contact < 0 ? content.length : contact, 0, ...extras);
    return { ...next, root: previous.root, content };
  }
  async function put(
    type: string,
    slug: string,
    zh: any,
    en: any,
    pages?: [any, any],
    navigation?: any,
  ) {
    const model = await db.contentModel.findUniqueOrThrow({ where: { key: type } });
    const found = await db.entry.findFirst({
      where: { modelId: model.id, translations: { some: { slug } } },
      include: { translations: true },
    });
    if (found?.archived) throw new Error(`Refusing to restore archived content: ${type}/${slug}`);
    let entryId = found?.id;
    for (const [index, locale] of ['zh-TW', 'en'].entries()) {
      const old = found?.translations.find((t) => t.locale === locale);
      if (old && !updateExisting) continue;
      if (old && old.published === null) {
        changes.push(`Preserved unpublished ${type}/${slug}/${locale}`);
        continue;
      }
      const published = old?.published as any;
      const draft = old?.draft as any;
      const values = index ? en : zh;
      const payload = {
        slug: published?.slug ?? slug,
        data: { ...published?.data, ...values },
        seo: {
          ...published?.seo,
          title: values.title,
          description:
            values.summary ??
            (type === 'pages'
              ? index
                ? 'Explore ' + values.title + ' with ZEDOTECH Design.'
                : '了解 ZEDOTECH Design 的' + values.title + '。'
              : (published?.seo?.description ?? '')),
        },
        page: pages ? mergePage(published?.page, pages[index], slug) : (published?.page ?? null),
        ...(navigation
          ? { navigation }
          : published?.navigation
            ? { navigation: published.navigation }
            : {}),
      };
      const comparable = (p: any) =>
        p
          ? {
              slug: p.slug,
              data: p.data,
              seo: p.seo,
              page: p.page,
              ...(p.navigation ? { navigation: p.navigation } : {}),
            }
          : null;
      if (isDeepStrictEqual(comparable(published), payload)) continue;
      const dirty = old && !isDeepStrictEqual(draft, published);
      let saved = await service.save(
        type,
        { ...payload, locale, expectedRevision: old?.revision ?? 0 },
        actorId,
        entryId,
      );
      entryId = saved.data.entryId;
      try {
        await service.publish(entryId, { locale, expectedRevision: saved.data.revision }, actorId);
      } finally {
        // Do not publish or discard pre-existing edits, including edits to page layouts.
        if (dirty) {
          const current = await db.translation.findUniqueOrThrow({
            where: { entryId_locale: { entryId, locale } },
          });
          await service.save(
            type,
            { ...comparable(draft), locale, expectedRevision: current.revision },
            actorId,
            entryId,
          );
        }
      }
      changes.push(`${type}/${slug}/${locale}${dirty ? ' (original draft preserved)' : ''}`);
    }
    if (!entryId) throw new Error(`Could not resolve ${type}/${slug}`);
    return entryId;
  }
  const categories = {
    work: await put(
      'product_categories',
      'work-spaces',
      { title: '工作空間' },
      { title: 'Work spaces' },
    ),
    living: await put(
      'product_categories',
      'living-spaces',
      { title: '生活空間' },
      { title: 'Living spaces' },
    ),
  };
  for (const item of demoItems(media, categories))
    await put(item.type, item.slug, item.zh, item.en, item.pages);
  const pages = await db.entry.findMany({
    where: { model: { key: 'pages' }, archived: false },
    include: { translations: true },
  });
  for (const [slug, zh, en] of [
    ['home', '首頁', 'Home'],
    ['about', '關於我們', 'About'],
    ['blog', '部落格', 'Blog'],
    ['build-with-silver', '網站建置', 'Website Services'],
  ]) {
    const target = pages.find((p) => p.translations.some((t) => t.slug === slug));
    if (!target) throw new Error(`Missing navigation target ${slug}`);
    await put(
      'navigation',
      slug,
      { title: zh, url: slug === 'home' ? '/' : `/${slug}` },
      { title: en, url: slug === 'home' ? '/' : `/${slug}` },
      undefined,
      { kind: 'page', pageId: target.id },
    );
  }
  for (const [model, zh, en] of [
    ['news', '觀點', 'Journal'],
    ['services', '服務', 'Services'],
    ['products', '產品', 'Products'],
  ])
    await put(
      'navigation',
      model,
      { title: zh, url: `/content/${model}` },
      { title: en, url: `/content/${model}` },
      undefined,
      { kind: 'collection', model },
    );
  // Keep the existing relative menu order; append new targets without changing user sorting.
  return { media, changes };
}
