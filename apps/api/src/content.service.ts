import {
  Injectable,
  Inject,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { Database } from './database';
import { auditActor } from './audit';
import {
  draftSchema,
  Field,
  modelSchema,
  validateData,
  validateModelChange,
  validatePage,
  publicFields,
  mediaReferences,
  localeSchema,
  Page,
  validatePagePath,
  cleanHtml,
} from './domain';
import type { PublishStatus } from '@silver/contracts';
import { SITE_SETTINGS_FIELDS, SITE_SETTINGS_INITIAL_VALUES } from './site-settings';
import { fieldSchema } from './domain';
const json = (v: unknown) => v as Prisma.InputJsonValue;
/** Admin-only publication state of a translation (see publishStatus in @silver/contracts). */
export function translationStatus(
  t: { draft: unknown; published: unknown },
  archived = false,
): { status: PublishStatus; hasUnpublishedChanges: boolean } {
  const hasUnpublishedChanges = !!t.published && !isDeepStrictEqual(t.draft, t.published);
  return {
    status: archived
      ? 'archived'
      : !t.published
        ? 'draft'
        : hasUnpublishedChanges
          ? 'changed'
          : 'published',
    hasUnpublishedChanges,
  };
}
/** Adds status/hasUnpublishedChanges to every translation of an admin entry payload. */
export function withStatus<E extends { archived: boolean; translations: any[] }>(entry: E): E {
  return {
    ...entry,
    translations: entry.translations.map((t) => ({
      ...t,
      ...translationStatus(t, entry.archived),
    })),
  };
}
@Injectable()
export class ContentService {
  constructor(@Inject(Database) private db: Database) {}
  async syncMedia(tx: Prisma.TransactionClient, translation: any, fields: Field[]) {
    await tx.mediaReference.deleteMany({ where: { translationId: translation.id } });
    for (const published of [false, true]) {
      const payload = (published ? translation.published : translation.draft) as any;
      if (!payload) continue;
      const visibleFields = published
        ? fields
        : fields.map((f) => ({ ...f, public: true, disabled: false }));
      const ids = mediaReferences(visibleFields, payload.data, payload.page).filter(
        (id) => z.uuid().safeParse(id).success,
      );
      const media = await tx.media.findMany({ where: { id: { in: ids } }, select: { id: true } });
      if (media.length)
        await tx.mediaReference.createMany({
          data: media.map((m) => ({ mediaId: m.id, translationId: translation.id, published })),
          skipDuplicates: true,
        });
    }
  }
  async initializeMediaIndex() {
    await this.db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "SiteState" WHERE id = 'site' FOR UPDATE`;
        const state = await tx.siteState.findUnique({ where: { id: 'site' } });
        if (state?.mediaIndexed) return;
        const rows = await tx.translation.findMany({
          include: { entry: { include: { model: true } } },
        });
        for (const t of rows) await this.syncMedia(tx, t, t.entry.model.fields as Field[]);
        await tx.siteState.upsert({
          where: { id: 'site' },
          create: { id: 'site', mediaIndexed: true },
          update: { mediaIndexed: true },
        });
      },
      { timeout: 60000 },
    );
  }
  /**
   * Startup upgrade: append the site settings fields a deployment's `site` model is missing (added
   * after it was created), leaving existing fields and values untouched. Existing site entries get
   * the initial values of the newly added fields only (draft and live alike, so their publication
   * state is unchanged). Idempotent: once every field exists this does nothing.
   */
  async initializeSiteSettings() {
    const actorId = 'system:site-settings-upgrade';
    await this.db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "SiteState" WHERE id = 'site' FOR UPDATE`;
        const model = await tx.contentModel.findUnique({ where: { key: 'site' } });
        if (!model) return;
        const fields = model.fields as unknown as Field[];
        const added = SITE_SETTINGS_FIELDS.filter((f) => !fields.some((x) => x.key === f.key)).map(
          (f) => fieldSchema.parse(f),
        );
        if (!added.length) return;
        const next = [...fields, ...added];
        const updated = await tx.contentModel.update({
          where: { id: model.id },
          data: { fields: json(next), version: { increment: 1 } },
        });
        await tx.modelVersion.create({
          data: {
            modelId: model.id,
            version: updated.version,
            definition: json({
              key: model.key,
              name: model.name,
              ...(model.nameEn ? { nameEn: model.nameEn } : {}),
              singleton: model.singleton,
              fields: next,
            }),
            actorId,
          },
        });
        await tx.audit.create({
          data: { ...(await auditActor(tx, actorId)), action: 'model.update', subjectId: model.id },
        });
        const initial = added.filter((f) => f.key in SITE_SETTINGS_INITIAL_VALUES);
        const fill = (snapshot: any) => {
          if (!snapshot?.data) return snapshot;
          const data = { ...snapshot.data };
          for (const f of initial)
            if (data[f.key] === undefined) data[f.key] = SITE_SETTINGS_INITIAL_VALUES[f.key];
          return { ...snapshot, data };
        };
        const translations = initial.length
          ? await tx.translation.findMany({ where: { entry: { modelId: model.id } } })
          : [];
        for (const t of translations) {
          const draft = fill(t.draft),
            published = fill(t.published);
          if (isDeepStrictEqual(draft, t.draft) && isDeepStrictEqual(published, t.published))
            continue;
          const saved = await tx.translation.update({
            where: { id: t.id },
            data: {
              draft: json(draft),
              ...(published ? { published: json(published) } : {}),
              revision: { increment: 1 },
            },
          });
          await tx.revision.create({
            data: { translationId: t.id, revision: saved.revision, payload: json(draft), actorId },
          });
        }
        await this.touch(tx);
      },
      { timeout: 60000 },
    );
  }
  async touch(tx: Prisma.TransactionClient) {
    await tx.siteState.upsert({
      where: { id: 'site' },
      create: { id: 'site' },
      update: { version: { increment: 1 } },
    });
  }
  async models() {
    return { data: await this.db.contentModel.findMany({ orderBy: { createdAt: 'asc' } }) };
  }
  async saveModel(input: unknown, actorId: string, id?: string) {
    const raw = z
      .object({ definition: modelSchema, expectedVersion: z.number().int().min(0) })
      .parse(input);
    const next = raw.definition;
    return this.db.$transaction(async (tx) => {
      for (const f of next.fields)
        if (
          f.type === 'relation' &&
          f.target !== next.key &&
          !(await tx.contentModel.findUnique({ where: { key: f.target } }))
        )
          throw new BadRequestException('關聯目標不存在');
      if (!id) {
        const m = await tx.contentModel.create({ data: { ...next, fields: json(next.fields) } });
        await tx.modelVersion.create({
          data: { modelId: m.id, version: 1, definition: json(next), actorId },
        });
        await this.touch(tx);
        await tx.audit.create({
          data: { ...(await auditActor(tx, actorId)), action: 'model.create', subjectId: m.id },
        });
        return { data: m };
      }
      await tx.$queryRaw`SELECT id FROM "ContentModel" WHERE id = ${id} FOR UPDATE`;
      const old = await tx.contentModel.findUniqueOrThrow({ where: { id } });
      if (old.version !== raw.expectedVersion)
        throw new ConflictException('模型已被更新，請重新載入');
      validateModelChange(old, next);
      const translations = await tx.translation.findMany({ where: { entry: { modelId: id } } });
      const invalid: string[] = [];
      const newlyRequired = next.fields.filter(
        (f) =>
          f.required &&
          !f.disabled &&
          !(old.fields as unknown as Field[]).find((o) => o.key === f.key)?.required,
      );
      for (const t of translations) {
        for (const snapshot of [t.draft, t.published])
          if (snapshot) {
            try {
              const values = (snapshot as any).data;
              validateData(next.fields, values, snapshot === t.published);
              validateData(
                newlyRequired,
                Object.fromEntries(
                  newlyRequired
                    .filter((f) => values[f.key] !== undefined)
                    .map((f) => [f.key, values[f.key]]),
                ),
                true,
              );
            } catch {
              invalid.push(t.entryId + ':' + t.locale);
              break;
            }
          }
      }
      if (invalid.length)
        throw new BadRequestException({
          message: '模型變更會使既有資料失效，請先補齊資料',
          details: [...new Set(invalid)],
        });
      // Reject a model change that would silently invalidate another page's field mapping.
      const affected: string[] = [];
      const pages = await tx.translation.findMany({
        where: { entry: { model: { key: 'pages' }, archived: false } },
      });
      const allowed = new Set(next.fields.filter((f) => f.public && !f.disabled).map((f) => f.key));
      function inspect(blocks: any[], pageId: string) {
        for (const b of blocks) {
          if (b.type === 'ContentList' && b.props.model === next.key)
            for (const key of ['titleField', 'summaryField', 'imageField', 'linkField'])
              if (b.props[key] && !allowed.has(b.props[key]))
                affected.push(`${pageId} · ${b.props.id} · ${b.props[key]}`);
          if (b.type === 'Columns') {
            inspect(b.props.left, pageId);
            inspect(b.props.right, pageId);
          }
        }
      }
      for (const page of pages)
        for (const snapshot of [page.draft, page.published])
          if ((snapshot as any)?.page)
            inspect((snapshot as any).page.content, `${page.entryId}:${page.locale}`);
      if (affected.length)
        throw new BadRequestException({
          message: '模型變更會使頁面元件失效，請先修改以下頁面的欄位映射',
          details: [...new Set(affected)],
        });
      const m = await tx.contentModel.update({
        where: { id },
        data: {
          name: next.name,
          nameEn: next.nameEn,
          fields: json(next.fields),
          version: { increment: 1 },
        },
      });
      await tx.modelVersion.create({
        data: { modelId: id, version: m.version, definition: json(next), actorId },
      });
      for (const t of translations) {
        const draft = {
          ...(t.draft as any),
          data: validateData(next.fields, (t.draft as any).data),
        };
        const published = t.published
          ? {
              ...(t.published as any),
              data: validateData(next.fields, (t.published as any).data, true),
            }
          : null;
        let updated = t;
        if (!isDeepStrictEqual(draft, t.draft) || !isDeepStrictEqual(published, t.published)) {
          updated = await tx.translation.update({
            where: { id: t.id },
            data: {
              draft: json(draft),
              published: published ? json(published) : Prisma.DbNull,
              revision: { increment: 1 },
            },
          });
          await tx.revision.create({
            data: {
              translationId: t.id,
              revision: updated.revision,
              payload: json(draft),
              actorId,
            },
          });
        }
        await this.syncMedia(tx, updated, next.fields);
      }
      await this.touch(tx);
      await tx.audit.create({
        data: { ...(await auditActor(tx, actorId)), action: 'model.update', subjectId: id },
      });
      return { data: m };
    });
  }
  async listAdmin(type: string, query: Record<string, string | undefined> = {}) {
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .parse(query.page ?? 1);
    const pageSize = z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .parse(query.pageSize ?? 20);
    const where: Prisma.EntryWhereInput = {
      model: { key: type },
      ...(query.archived !== undefined ? { archived: query.archived === 'true' } : {}),
    };
    if (query.search)
      where.translations = {
        some: {
          OR: [
            { slug: { contains: query.search, mode: 'insensitive' } },
            { draft: { path: ['data', 'title'], string_contains: query.search } },
          ],
        },
      };
    return {
      data: (
        await this.db.entry.findMany({
          where,
          include: { translations: true },
          orderBy: ['pages', 'navigation'].includes(type)
            ? [{ sortOrder: 'asc' }, { id: 'asc' }]
            : { createdAt: 'desc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
        })
      ).map(withStatus),
      meta: { page, pageSize, total: await this.db.entry.count({ where }) },
    };
  }
  async reorderPages(input: unknown, actorId: string, type = 'pages') {
    const body = z
      .object({
        ids: z.array(z.string().uuid()).max(10000),
        expectedIds: z.array(z.string().uuid()).max(10000),
      })
      .strict()
      .parse(input);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "ContentModel" WHERE key = ${type} FOR UPDATE`;
      const entries = await tx.entry.findMany({
        where: { model: { key: type }, archived: false },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      });
      const current = entries.map((e) => e.id);
      if (JSON.stringify(current) !== JSON.stringify(body.expectedIds))
        throw new ConflictException('頁面列表或排序已變更，請重新載入後再試');
      if (
        body.ids.length !== current.length ||
        new Set(body.ids).size !== current.length ||
        body.ids.some((id) => !current.includes(id))
      )
        throw new BadRequestException('排序必須包含所有使用中的網站頁面，且不可重複');
      for (const [sortOrder, id] of body.ids.entries())
        await tx.entry.update({ where: { id }, data: { sortOrder } });
      await this.touch(tx);
      await tx.audit.create({
        data: { ...(await auditActor(tx, actorId)), action: type + '.reorder', subjectId: type },
      });
      return { data: { ids: body.ids } };
    });
  }
  async assertReferences(
    tx: any,
    fields: Field[],
    data: Record<string, unknown>,
    page: Page | null,
  ) {
    for (const f of fields.filter((f) => !f.disabled && f.type === 'relation')) {
      const v = data[f.key];
      const ids = (f.multiple ? v : [v]) as string[] | undefined;
      for (const id of ids ?? [])
        if (
          id &&
          !(await tx.entry.findFirst({ where: { id, archived: false, model: { key: f.target } } }))
        )
          throw new BadRequestException(`${f.label}關聯不存在或已封存`);
    }
    const mediaIds = mediaReferences(
      fields.map((f) => ({ ...f, public: true })),
      data,
      page,
    );
    for (const id of mediaIds.sort()) {
      await tx.$queryRaw`SELECT id FROM "Media" WHERE id = ${id} FOR UPDATE`;
      if (!(await tx.media.findFirst({ where: { id, archived: false } })))
        throw new BadRequestException('媒體不存在');
    }
    async function blocks(items: any[]) {
      for (const b of items) {
        if (b.type === 'ContentList') {
          const model = await tx.contentModel.findUnique({ where: { key: b.props.model } });
          if (!model) throw new BadRequestException('列表的內容類型不存在');
          for (const k of ['titleField', 'imageField', 'summaryField', 'linkField']) {
            const key = b.props[k];
            if (
              key &&
              !(model.fields as Field[]).some((f) => f.key === key && f.public && !f.disabled)
            )
              throw new BadRequestException('列表只能綁定公開欄位');
          }
        }
        if (b.type === 'Columns') {
          await blocks(b.props.left);
          await blocks(b.props.right);
        }
      }
    }
    if (page) await blocks(page.content);
  }
  async save(type: string, input: unknown, actorId: string, entryId?: string) {
    const body = draftSchema.parse(input);
    if (type === 'pages') validatePagePath(body.slug);
    if (body.navigation && type !== 'navigation')
      throw new BadRequestException('只有導覽選單可設定連結目標');
    const page = validatePage(body.page);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "ContentModel" WHERE key = ${type} FOR UPDATE`;
      const model = await tx.contentModel.findUnique({ where: { key: type } });
      if (!model) throw new NotFoundException('內容類型不存在');
      const fields = model.fields as unknown as Field[];
      const data = validateData(fields, body.data);
      if (page && !['pages', 'services'].includes(type))
        throw new BadRequestException('此內容類型不可使用版面配置');
      await this.assertReferences(tx, fields, data, page);
      let entry = entryId
        ? await tx.entry.findFirst({ where: { id: entryId, modelId: model.id } })
        : null;
      if (entryId && !entry) throw new NotFoundException();
      if (entry?.archived) throw new BadRequestException('請先取消封存');
      if (!entry) {
        if (model.singleton && (await tx.entry.count({ where: { modelId: model.id } })))
          throw new ConflictException('此類型只能有一筆內容');
        const last = await tx.entry.aggregate({
          where: { modelId: model.id },
          _max: { sortOrder: true },
        });
        entry = await tx.entry.create({
          data: { modelId: model.id, sortOrder: (last._max.sortOrder ?? -1) + 1 },
        });
      }
      const existing = await tx.translation.findUnique({
        where: { entryId_locale: { entryId: entry.id, locale: body.locale } },
      });
      for (const f of fields.filter((f) => f.disabled)) {
        const previous = (existing?.draft as any)?.data?.[f.key];
        if (
          body.data[f.key] !== undefined &&
          JSON.stringify(body.data[f.key]) !== JSON.stringify(previous)
        )
          throw new BadRequestException(`停用欄位 ${f.label} 不可修改`);
        if (previous !== undefined)
          data[f.key] =
            f.type === 'richtext' && typeof previous === 'string' ? cleanHtml(previous) : previous;
      }
      if (
        type === 'pages' &&
        (await tx.pageRedirect.findFirst({
          where: { locale: body.locale, path: body.slug, entryId: { not: entry.id } },
        }))
      )
        throw new ConflictException('此路徑仍用於其他頁面的舊網址轉址');
      if (
        body.navigation?.kind === 'page' &&
        !(await tx.entry.findFirst({
          where: { id: body.navigation.pageId, archived: false, model: { key: 'pages' } },
        }))
      )
        throw new BadRequestException('導覽目標頁面不存在');
      if (
        body.navigation?.kind === 'collection' &&
        !(await tx.contentModel.findFirst({
          where: {
            key: body.navigation.model,
            singleton: false,
            NOT: { key: { in: ['pages', 'navigation'] } },
          },
        }))
      )
        throw new BadRequestException('導覽目標內容列表不存在');
      if ((existing?.revision ?? 0) !== body.expectedRevision)
        throw new ConflictException('內容已被其他人更新，請重新載入');
      const duplicate = await tx.translation.findFirst({
        where: {
          locale: body.locale,
          slug: body.slug,
          entry: { modelId: model.id, archived: false },
          NOT: { entryId: entry.id },
        },
      });
      if (duplicate) throw new ConflictException('同語言的網址已使用');
      const payload = {
        data,
        seo: body.seo,
        page,
        slug: body.slug,
        modelVersion: model.version,
        ...(body.navigation
          ? { navigation: body.navigation }
          : (existing?.draft as any)?.navigation
            ? { navigation: (existing!.draft as any).navigation }
            : {}),
      };
      const t = await tx.translation.upsert({
        where: { entryId_locale: { entryId: entry.id, locale: body.locale } },
        create: { entryId: entry.id, locale: body.locale, slug: body.slug, draft: json(payload) },
        update: { slug: body.slug, draft: json(payload), revision: { increment: 1 } },
      });
      await tx.revision.create({
        data: { translationId: t.id, revision: t.revision, payload: json(payload), actorId },
      });
      await this.syncMedia(tx, t, fields);
      await this.touch(tx);
      await tx.audit.create({
        data: { ...(await auditActor(tx, actorId)), action: 'content.save', subjectId: entry.id },
      });
      return { data: { ...t, entryId: entry.id, ...translationStatus(t) } };
    });
  }
  async publish(id: string, input: unknown, actorId: string, unpublish = false) {
    const body = z
      .object({ locale: localeSchema, expectedRevision: z.number().int() })
      .parse(input);
    return this.db.$transaction(async (tx) => {
      const entry = await tx.entry.findUniqueOrThrow({ where: { id }, include: { model: true } });
      await tx.$queryRaw`SELECT id FROM "ContentModel" WHERE id = ${entry.modelId} FOR UPDATE`;
      if (entry.archived) throw new BadRequestException('封存內容無法發布');
      const t = await tx.translation.findUniqueOrThrow({
        where: { entryId_locale: { entryId: id, locale: body.locale } },
      });
      if (t.revision !== body.expectedRevision)
        throw new ConflictException('內容已被更新，請重新載入');
      const model = await tx.contentModel.findUniqueOrThrow({ where: { id: entry.modelId } });
      const draft = t.draft as any;
      if (!unpublish) {
        if (model.key === 'pages') validatePagePath(draft.slug);
        draft.data = validateData(model.fields as unknown as Field[], draft.data, true);
        await this.assertReferences(
          tx,
          model.fields as unknown as Field[],
          draft.data,
          validatePage(draft.page),
        );
        const collision = await tx.translation.findFirst({
          where: {
            locale: body.locale,
            entry: { modelId: entry.modelId, archived: false },
            NOT: { entryId: id },
            published: { path: ['slug'], equals: draft.slug },
          },
        });
        if (collision) throw new ConflictException('此網址仍由另一筆已發布內容使用');
        if (model.key === 'pages') {
          const oldSlug = (t.published as any)?.slug;
          if (oldSlug && oldSlug !== draft.slug)
            await tx.pageRedirect.upsert({
              where: { locale_path: { locale: body.locale, path: oldSlug } },
              create: { locale: body.locale, path: oldSlug, entryId: id },
              update: { entryId: id },
            });
        }
      }
      const updated = await tx.translation.update({
        where: { id: t.id },
        data: {
          published: unpublish ? Prisma.DbNull : json(draft),
          ...(!unpublish ? { draft: json(draft) } : {}),
          publishedAt: unpublish ? null : new Date(),
          revision: { increment: 1 },
        },
      });
      await this.syncMedia(tx, updated, model.fields as Field[]);
      await tx.revision.create({
        data: {
          translationId: t.id,
          revision: updated.revision,
          payload: t.draft as Prisma.InputJsonValue,
          actorId,
        },
      });
      await this.touch(tx);
      await tx.audit.create({
        data: {
          ...(await auditActor(tx, actorId)),
          action: unpublish ? 'content.unpublish' : 'content.publish',
          subjectId: id,
        },
      });
      return { data: { ...updated, ...translationStatus(updated) } };
    });
  }
  async archive(id: string, actorId: string, archived = true) {
    return this.db.$transaction(async (tx) => {
      const e = await tx.entry.findUniqueOrThrow({ where: { id } });
      await tx.$queryRaw`SELECT id FROM "ContentModel" WHERE id = ${e.modelId} FOR UPDATE`;
      if (!archived) {
        const translations = await tx.translation.findMany({ where: { entryId: id } });
        for (const translation of translations) {
          const collision = await tx.translation.findFirst({
            where: {
              locale: translation.locale,
              slug: translation.slug,
              entry: { modelId: e.modelId, archived: false },
              NOT: { entryId: id },
            },
          });
          if (collision) throw new ConflictException('此網址已由其他內容使用，無法取消封存');
        }
        // Restore as drafts; making content public always requires an explicit publication.
        const model = await tx.contentModel.findUniqueOrThrow({ where: { id: e.modelId } });
        for (const translation of translations) {
          const restored = await tx.translation.update({
            where: { id: translation.id },
            data: { published: Prisma.DbNull, publishedAt: null, revision: { increment: 1 } },
          });
          await tx.revision.create({
            data: {
              translationId: translation.id,
              revision: restored.revision,
              payload: restored.draft as Prisma.InputJsonValue,
              actorId,
            },
          });
          await this.syncMedia(tx, restored, model.fields as Field[]);
        }
      }
      await tx.entry.update({ where: { id }, data: { archived } });
      await this.touch(tx);
      await tx.audit.create({
        data: {
          ...(await auditActor(tx, actorId)),
          action: archived ? 'content.archive' : 'content.restore',
          subjectId: id,
        },
      });
      return { data: { id, archived } };
    });
  }
  async serialize(entry: any, t: any, preview = false) {
    const payload = (preview ? t.draft : t.published) as any;
    if (!payload) return null;
    const fields = entry.model.fields as Field[];
    const data = publicFields(fields, payload.data);
    for (const f of fields.filter((f) => f.type === 'relation' && data[f.key])) {
      const ids = f.multiple ? (data[f.key] as string[]) : [data[f.key] as string];
      const targets = await this.db.entry.findMany({
        where: {
          id: { in: ids },
          archived: false,
          model: { key: f.target },
          translations: { some: { locale: t.locale, published: { not: Prisma.DbNull } } },
        },
        select: { id: true },
      });
      const allowed = new Set(targets.map((x) => x.id));
      data[f.key] = f.multiple
        ? ids.filter((id) => allowed.has(id))
        : allowed.has(ids[0])
          ? ids[0]
          : null;
    }
    return {
      id: entry.id,
      type: entry.model.key,
      locale: t.locale,
      slug: payload.slug,
      data,
      seo: payload.seo,
      page: payload.page,
      revision: preview ? t.revision : undefined,
      translations: preview
        ? []
        : (
            entry.translations ??
            (await this.db.translation.findMany({
              where: { entryId: entry.id, published: { not: Prisma.DbNull } },
              select: { locale: true, published: true },
            }))
          )
            .filter((x: any) => x.published)
            .map((x: any) => ({ locale: x.locale, slug: x.published.slug })),
    };
  }
  async published(type: string, query: Record<string, string | undefined>) {
    const locale = localeSchema.parse(query.locale ?? 'zh-TW');
    const page = z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .parse(query.page ?? 1),
      pageSize = z.coerce
        .number()
        .int()
        .min(1)
        .max(100)
        .parse(query.pageSize ?? 20);
    const model = await this.db.contentModel.findUnique({ where: { key: type } });
    if (!model) throw new NotFoundException('內容類型不存在');
    const where: Prisma.TranslationWhereInput = {
      locale,
      published: { not: Prisma.DbNull },
      entry: { modelId: model.id, archived: false },
    };
    const conditions: Prisma.TranslationWhereInput[] = [];
    if (query.slug) conditions.push({ published: { path: ['slug'], equals: query.slug } });
    if (query.filterField) {
      const f = (model.fields as unknown as Field[]).find(
        (x) =>
          x.key === query.filterField &&
          (x.filterable ||
            (['news', 'products'].includes(type) &&
              x.key === 'category' &&
              x.type === 'relation')) &&
          x.public &&
          !x.disabled,
      );
      if (!f) throw new BadRequestException('不允許篩選此欄位');
      let value: unknown = query.filterValue ?? '';
      if (f.type === 'relation') {
        const id = z.uuid().parse(value);
        const target = await this.db.entry.findFirst({
          where: {
            id,
            archived: false,
            model: { key: f.target },
            translations: { some: { locale, published: { not: Prisma.DbNull } } },
          },
          select: { id: true },
        });
        if (!target) return { data: [], meta: { page, pageSize, total: 0 } };
      }
      if (f.type === 'number') value = z.coerce.number().parse(value);
      if (f.type === 'boolean') {
        if (!['true', 'false'].includes(String(value))) throw new BadRequestException('布林值無效');
        value = value === 'true';
      }
      conditions.push({
        published: {
          path: ['data', f.key],
          ...(f.type === 'relation' && f.multiple
            ? { array_contains: [value] as any }
            : { equals: json(value) }),
        },
      });
    }
    if (conditions.length) where.AND = conditions;
    const [rows, total] = await Promise.all([
      this.db.translation.findMany({
        where,
        include: {
          entry: {
            include: {
              model: true,
              translations: {
                where: { published: { not: Prisma.DbNull } },
                select: { locale: true, published: true },
              },
            },
          },
        },
        orderBy:
          type === 'pages'
            ? [{ entry: { sortOrder: 'asc' } }, { id: 'asc' }]
            : [{ publishedAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.translation.count({ where }),
    ]);
    return {
      data: await Promise.all(rows.map((t) => this.serialize(t.entry, t))),
      meta: { page, pageSize, total },
    };
  }
  async detail(type: string, id: string, locale: string) {
    localeSchema.parse(locale);
    const entry = await this.db.entry.findFirst({
      where: { id, archived: false, model: { key: type } },
      include: {
        model: true,
        translations: { where: { published: { not: Prisma.DbNull } } },
      },
    });
    const translation = entry?.translations.find((t) => t.locale === locale);
    if (!entry || !translation) throw new NotFoundException();
    return { data: await this.serialize(entry, translation) };
  }
  async preview(id: string, locale: string) {
    const e = await this.db.entry.findFirst({
      where: { id, archived: false },
      include: { model: true, translations: { where: { locale } } },
    });
    if (!e?.translations[0]) throw new NotFoundException();
    return { data: await this.serialize(e, e.translations[0], true) };
  }
  /**
   * Draft of the entry/locale a preview token is scoped to, as a public detail response. Returns
   * null when the token does not cover this exact entry, locale and model (callers then fall back
   * to the published version).
   */
  async previewDetail(
    scope: { entryId: string; locale: string } | null,
    type: string,
    id: string,
    locale: string,
  ) {
    if (!scope || scope.entryId !== id || scope.locale !== locale) return null;
    const e = await this.db.entry.findFirst({
      where: { id, archived: false, model: { key: type } },
      include: { model: true, translations: { where: { locale } } },
    });
    if (!e?.translations[0]) return null;
    return this.serialize(e, e.translations[0], true);
  }
  /** Draft of the scoped page when the requested path is that draft's path (see previewDetail). */
  async previewPage(
    scope: { entryId: string; locale: string } | null,
    path: string,
    locale: string,
  ) {
    if (!scope || scope.locale !== locale) return null;
    const e = await this.db.entry.findFirst({
      where: { id: scope.entryId, archived: false, model: { key: 'pages' } },
      include: { model: true, translations: { where: { locale } } },
    });
    const t = e?.translations[0];
    if (!e || !t || (t.draft as any)?.slug !== path) return null;
    return this.serialize(e, t, true);
  }
  async mediaAllowed(id: string, preview?: { entryId: string; locale: string }) {
    const published = await this.db.mediaReference.findFirst({
      where: {
        mediaId: id,
        published: true,
        translation: { published: { not: Prisma.DbNull }, entry: { archived: false } },
      },
      select: { id: true },
    });
    if (published) return true;
    if (!preview) return false;
    // Preview only authorizes the public media fields of the scoped draft.
    const t = await this.db.translation.findUnique({
      where: { entryId_locale: { entryId: preview.entryId, locale: preview.locale } },
      include: { entry: { include: { model: true } } },
    });
    return (
      !!t &&
      !t.entry.archived &&
      mediaReferences(
        t.entry.model.fields as Field[],
        (t.draft as any).data,
        (t.draft as any).page,
      ).includes(id)
    );
  }
}
