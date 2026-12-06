import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Param,
  Query,
  Body,
  Req,
  Res,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiBody, ApiQuery, ApiOperation } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { Database } from './database';
import { listAudit } from './audit';
import {
  Security,
  clearSessionCookies,
  hashToken,
  passwordHash,
  passwordMatches,
  PREVIEW_TTL_SECONDS,
} from './security';
import { Prisma } from '@prisma/client';
import { ContentService, withStatus } from './content.service';
import { WebsiteService, modelName } from './website.service';
import { localeSchema, Field } from './domain';
import { settings } from './config';
import { Inject } from '@nestjs/common';
@ApiTags('Silver API v1')
@Controller('api/v1')
export class ApiController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Security) private security: Security,
    @Inject(ContentService) private content: ContentService,
    @Inject(WebsiteService) private website: WebsiteService,
  ) {}
  @Get('health') async health() {
    await this.db.$queryRaw`SELECT 1`;
    return { data: { status: 'ok' } };
  }
  @Post('admin/login')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['email', 'password'],
      properties: { email: { type: 'string', format: 'email' }, password: { type: 'string' } },
    },
  })
  async login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const b = z
      .object({
        email: z
          .email()
          .max(254)
          .transform((v) => v.toLowerCase()),
        password: z.string().min(1).max(256),
      })
      .parse(body);
    return this.security.login(b.email, b.password, req, res);
  }
  @Get('admin/me') async me(@Req() req: Request) {
    const u = await this.security.user(req);
    const s = await this.db.session.findUniqueOrThrow({
      where: { id: hashToken(req.cookies.silver_session) },
    });
    return { data: { id: u.id, name: u.name, email: u.email, role: u.role, csrf: s.csrf } };
  }
  @Post('admin/password') async changePassword(@Body() body: unknown, @Req() req: Request) {
    const user = await this.security.user(req);
    const input = z
      .object({
        currentPassword: z.string().min(1).max(256),
        newPassword: z.string().min(12).max(128),
      })
      .strict()
      .parse(body);
    if (!passwordMatches(input.currentPassword, user.passwordHash))
      throw new ForbiddenException('目前密碼不正確');
    await this.db.$transaction([
      this.db.user.update({
        where: { id: user.id },
        data: { passwordHash: passwordHash(input.newPassword) },
      }),
      this.db.session.deleteMany({
        where: { userId: user.id, id: { not: hashToken(req.cookies.silver_session) } },
      }),
    ]);
    return { data: { ok: true } };
  }
  @Post('admin/logout') async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.security.user(req);
    await this.db.session.deleteMany({ where: { id: hashToken(req.cookies.silver_session) } });
    clearSessionCookies(res);
    return { data: { ok: true } };
  }
  @Get('admin/models') async models() {
    return this.content.models();
  }
  @Post('admin/models') async createModel(@Body() body: unknown, @Req() req: Request) {
    const u = await this.security.user(req, ['BUILDER']);
    return this.content.saveModel(body, u.id);
  }
  @Put('admin/models/:id') async updateModel(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const u = await this.security.user(req, ['BUILDER']);
    return this.content.saveModel(body, u.id, id);
  }
  @Get('admin/models/:id/versions') async modelVersions(
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    await this.security.user(req, ['BUILDER']);
    return {
      data: await this.db.modelVersion.findMany({
        where: { modelId: id },
        orderBy: { version: 'desc' },
      }),
    };
  }
  @Get('admin/content/:type') async entries(
    @Param('type') type: string,
    @Query() query: Record<string, string>,
  ) {
    return this.content.listAdmin(type, query);
  }
  @Get('admin/site-structure') async structureAdmin() {
    return this.website.adminStructure();
  }
  @Get('admin/dashboard') async dashboard(@Req() req: Request) {
    const user = await this.security.user(req);
    // Site settings and menu items are not "content" in the recent list.
    const listed = { archived: false, model: { key: { notIn: ['site', 'navigation'] } } };
    const [rows, touched, pendingIds, media, unread] = await Promise.all([
      this.db.$queryRaw<
        any[]
      >`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM "Translation" t WHERE t."entryId" = e.id AND t.published IS NOT NULL))::int AS published, COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM "Translation" t WHERE t."entryId" = e.id AND t.draft IS DISTINCT FROM t.published))::int AS drafts FROM "Entry" e WHERE NOT e.archived`,
      // Most recently saved translations; a few extra so that five distinct entries remain.
      this.db.translation.findMany({
        where: { entry: listed },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        select: { entryId: true },
        take: 40,
      }),
      // Entries with a language whose draft is not live yet (never published, or changed since).
      this.db.$queryRaw<
        { id: string }[]
      >`SELECT e.id FROM "Entry" e WHERE NOT e.archived AND EXISTS (SELECT 1 FROM "Translation" t WHERE t."entryId" = e.id AND t.draft IS DISTINCT FROM t.published) ORDER BY (SELECT MAX(t."updatedAt") FROM "Translation" t WHERE t."entryId" = e.id) DESC, e.id LIMIT 5`,
      this.db.media.count({ where: { archived: false } }),
      user.role === 'EDITOR' ? null : this.db.inquiry.count({ where: { status: 'NEW' } }),
    ]);
    const recentIds = [...new Set(touched.map((t) => t.entryId))].slice(0, 5);
    const wanted = [...new Set([...recentIds, ...pendingIds.map((p) => p.id)])];
    const entries = wanted.length
      ? await this.db.entry.findMany({
          where: { id: { in: wanted } },
          include: { model: true, translations: true },
        })
      : [];
    const byId = new Map(entries.map((e) => [e.id, withStatus(e)]));
    const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter((e) => !!e);
    return {
      data: {
        ...rows[0],
        recent: pick(recentIds),
        pending: pick(pendingIds.map((p) => p.id)),
        media,
        unreadInquiries: unread,
      },
    };
  }
  @Post('admin/navigation/order') async reorderNavigation(
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const user = await this.security.user(req);
    return this.content.reorderPages(body, user.id, 'navigation');
  }
  @Get('site/structure') async structure(
    @Query('locale') locale = 'zh-TW',
    @Query('version') version?: string,
  ) {
    return this.website.structure(locale, version);
  }
  @Get('schemas') async schemas() {
    const models = await this.db.contentModel.findMany({ orderBy: { createdAt: 'asc' } });
    return {
      data: models.map((m) => ({
        key: m.key,
        name: m.name,
        nameEn: modelName(m, 'en'),
        singleton: m.singleton,
        fields: (m.fields as Field[])
          .filter((f) => f.public && !f.disabled)
          // Editor guidance stays in the admin.
          .map(({ help: _help, ...f }) => ({
            ...f,
            filterable:
              f.filterable ||
              (['news', 'products'].includes(m.key) &&
                f.key === 'category' &&
                f.type === 'relation'),
          })),
      })),
    };
  }
  @Post('admin/pages/order') async reorderPages(@Body() body: unknown, @Req() req: Request) {
    const user = await this.security.user(req);
    return this.content.reorderPages(body, user.id);
  }
  @Get('admin/content/:type/:id') async entry(
    @Param('type') type: string,
    @Param('id') id: string,
  ) {
    return {
      data: withStatus(
        await this.db.entry.findFirstOrThrow({
          where: { id, model: { key: type } },
          include: { translations: true },
        }),
      ),
    };
  }
  @Post('admin/content/:type') async create(
    @Param('type') type: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const u = await this.security.user(req);
    if (type === 'site' && u.role === 'EDITOR') throw new ForbiddenException();
    return this.content.save(type, body, u.id);
  }
  @Put('admin/content/:type/:id') async save(
    @Param('type') type: string,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const u = await this.security.user(req);
    if (type === 'site' && u.role === 'EDITOR') throw new ForbiddenException();
    return this.content.save(type, body, u.id, id);
  }
  async canEdit(id: string, req: Request) {
    const u = await this.security.user(req);
    const e = await this.db.entry.findUniqueOrThrow({ where: { id }, include: { model: true } });
    if (e.model.key === 'site' && u.role === 'EDITOR') throw new ForbiddenException();
    return u;
  }
  @Get('admin/entries/:id/revisions') async revisions(
    @Param('id') id: string,
    @Query('locale') locale = 'zh-TW',
  ) {
    localeSchema.parse(locale);
    const t = await this.db.translation.findUniqueOrThrow({
      where: { entryId_locale: { entryId: id, locale } },
    });
    return {
      data: await this.db.revision.findMany({
        where: { translationId: t.id },
        orderBy: { revision: 'desc' },
        take: 50,
      }),
    };
  }
  @Post('admin/entries/:id/revisions/:revision/restore') async restoreRevision(
    @Param('id') id: string,
    @Param('revision') revision: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const user = await this.canEdit(id, req);
    const input = z
      .object({ locale: localeSchema, expectedRevision: z.number().int().min(1) })
      .strict()
      .parse(body);
    const entry = await this.db.entry.findUniqueOrThrow({
      where: { id },
      include: { model: true },
    });
    const t = await this.db.translation.findUniqueOrThrow({
      where: { entryId_locale: { entryId: id, locale: input.locale } },
    });
    const snapshot = await this.db.revision.findUniqueOrThrow({
      where: {
        translationId_revision: {
          translationId: t.id,
          revision: z.coerce.number().int().min(1).parse(revision),
        },
      },
    });
    const p = snapshot.payload as any;
    return this.content.save(
      entry.model.key,
      {
        ...input,
        slug: p.slug,
        data: p.data,
        seo: p.seo,
        page: p.page,
        ...(p.navigation ? { navigation: p.navigation } : {}),
      },
      user.id,
      id,
    );
  }
  @Post('admin/entries/:id/publish') async publish(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const u = await this.canEdit(id, req);
    return this.content.publish(id, body, u.id);
  }
  @Post('admin/entries/:id/unpublish') async unpublish(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const u = await this.canEdit(id, req);
    return this.content.publish(id, body, u.id, true);
  }
  @Post('admin/entries/:id/archive') async archive(@Param('id') id: string, @Req() req: Request) {
    const u = await this.canEdit(id, req);
    return this.content.archive(id, u.id);
  }
  @Post('admin/entries/:id/restore') async restore(@Param('id') id: string, @Req() req: Request) {
    const user = await this.canEdit(id, req);
    return this.content.archive(id, user.id, false);
  }
  @Post('admin/entries/:id/preview') async previewLink(
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const { locale } = z.object({ locale: localeSchema }).parse(body);
    await this.content.preview(id, locale);
    return {
      data: { token: this.security.signPreview(id, locale), expiresIn: PREVIEW_TTL_SECONDS },
    };
  }
  @Get('preview') async preview(
    @Query('token') token: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const p = this.security.verifyPreview(token ?? '');
    return this.content.preview(p.entryId, p.locale);
  }
  @Get('content/:type')
  @ApiQuery({ name: 'locale', required: false, enum: ['zh-TW', 'en'] })
  async list(@Param('type') type: string, @Query() query: Record<string, string>) {
    if (type === 'navigation') {
      const structure = await this.website.structure(query.locale ?? 'zh-TW');
      const { page, pageSize, skip } = this.pagination(query);
      const links = structure.data.navigation;
      return {
        data: links.slice(skip, skip + pageSize).map((n: any) => ({
          id: n.id,
          type,
          locale: query.locale ?? 'zh-TW',
          slug: n.id,
          data: { title: n.title, url: n.url },
          seo: {},
          page: null,
        })),
        meta: { page, pageSize, total: links.length },
      };
    }
    return this.content.published(type, query);
  }
  /**
   * A `preview` token marks the response private and, when it is valid and scoped to exactly this
   * entry and locale, swaps in the draft (`preview.expiresAt` says so). Anything else falls back to
   * the published version, so an expired link shows the live page (or 404 when there is none).
   */
  previewHeaders(res: Response) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
  }
  @Get('content/:type/:id')
  @ApiQuery({ name: 'locale', required: false, enum: ['zh-TW', 'en'] })
  @ApiQuery({ name: 'preview', required: false, description: '草稿預覽憑證（後台產生）' })
  async detail(
    @Param('type') type: string,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
    @Query('locale') locale = 'zh-TW',
    @Query('preview') preview?: string,
  ) {
    if (preview !== undefined) {
      this.previewHeaders(res);
      localeSchema.parse(locale);
      const scope = this.security.previewScope(preview);
      const draft = await this.content.previewDetail(scope, type, id, locale);
      if (draft) return { data: draft, preview: { expiresAt: new Date(scope!.exp).toISOString() } };
    }
    if (type === 'navigation') {
      const result = await this.website.structure(locale);
      const item = result.data.navigation?.find((n: any) => n.id === id);
      if (!item) throw new NotFoundException();
      return {
        data: {
          id: item.id,
          type,
          locale,
          slug: item.id,
          data: { title: item.title, url: item.url },
          seo: {},
          page: null,
        },
      };
    }
    return this.content.detail(type, id, locale);
  }
  @Get('schemas/:type') async schema(@Param('type') type: string) {
    const m = await this.db.contentModel.findUnique({ where: { key: type } });
    if (!m) throw new NotFoundException();
    return {
      data: {
        key: m.key,
        name: m.name,
        nameEn: modelName(m, 'en'),
        version: m.version,
        singleton: m.singleton,
        fields: (m.fields as unknown as Field[])
          .filter((f) => f.public && !f.disabled)
          .map(({ help: _help, ...f }) => ({
            ...f,
            filterable:
              f.filterable ||
              (['news', 'products'].includes(type) &&
                f.key === 'category' &&
                f.type === 'relation'),
          })),
      },
    };
  }
  @Get('pages')
  @ApiQuery({ name: 'preview', required: false, description: '草稿預覽憑證（後台產生）' })
  async pages(@Query() query: Record<string, string>, @Res({ passthrough: true }) res: Response) {
    const path = query.path ?? query.slug;
    if (query.preview !== undefined) {
      this.previewHeaders(res);
      const locale = localeSchema.parse(query.locale ?? 'zh-TW');
      const scope = this.security.previewScope(query.preview);
      const draft = path ? await this.content.previewPage(scope, path, locale) : null;
      if (draft)
        return {
          data: [draft],
          meta: { page: 1, pageSize: 1, total: 1 },
          preview: { expiresAt: new Date(scope!.exp).toISOString() },
        };
    }
    const result = await this.content.published('pages', { ...query, slug: path });
    if (path && !result.data.length) {
      const alias = await this.db.pageRedirect.findUnique({
        where: { locale_path: { locale: query.locale ?? 'zh-TW', path } },
      });
      if (alias) {
        try {
          const target = await this.content.detail('pages', alias.entryId, query.locale ?? 'zh-TW');
          return {
            data: [target.data],
            meta: { page: 1, pageSize: 1, total: 1 },
            redirect: target.data?.slug === 'home' ? '/' : '/' + target.data?.slug,
          };
        } catch {
          /* Down/untranslated targets remain unavailable. */
        }
      }
    }
    return result;
  }
  @Get('site') async site(@Query('locale') locale = 'zh-TW') {
    const r = await this.content.published('site', { locale });
    return { data: r.data[0] ?? null };
  }
  @Post('inquiries') async inquiry(@Body() body: unknown, @Req() req: Request) {
    await this.security.rate('inquiry:' + req.ip, 5, 600);
    const b = z
      .object({
        name: z.string().trim().min(1).max(100),
        email: z.email().max(254),
        message: z.string().trim().min(5).max(5000),
        website: z.string().max(200).optional(),
      })
      .strict()
      .parse(body);
    if (b.website) return { data: { received: true } };
    await this.db.inquiry.create({ data: { name: b.name, email: b.email, message: b.message } });
    return { data: { received: true } };
  }
  @Get('admin/inquiries') async inquiries(
    @Req() req: Request,
    @Query() query: Record<string, string>,
  ) {
    await this.security.user(req, ['BUILDER', 'ADMIN']);
    const { page, pageSize, skip } = this.pagination(query);
    const where: Prisma.InquiryWhereInput = {
      ...(query.status ? { status: z.enum(['NEW', 'READ', 'DONE']).parse(query.status) } : {}),
      ...(query.search
        ? {
            OR: ['name', 'email', 'message'].map((key) => ({
              [key]: { contains: query.search, mode: 'insensitive' },
            })),
          }
        : {}),
    };
    return {
      data: await this.db.inquiry.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip,
        take: pageSize,
      }),
      meta: { page, pageSize, total: await this.db.inquiry.count({ where }) },
    };
  }
  @Patch('admin/inquiries/:id') async inquiryStatus(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    await this.security.user(req, ['BUILDER', 'ADMIN']);
    const b = z.object({ status: z.enum(['NEW', 'READ', 'DONE']) }).parse(body);
    return { data: await this.db.inquiry.update({ where: { id }, data: b }) };
  }
  @Get('admin/users') async users(@Req() req: Request) {
    await this.security.user(req, ['BUILDER', 'ADMIN']);
    return {
      data: await this.db.user.findMany({
        select: { id: true, email: true, name: true, role: true, active: true },
        orderBy: { createdAt: 'asc' },
      }),
    };
  }
  @Post('admin/users') async addUser(@Body() body: unknown, @Req() req: Request) {
    const u = await this.security.user(req, ['BUILDER', 'ADMIN']);
    const b = z
      .object({
        email: z
          .email()
          .max(254)
          .transform((s) => s.toLowerCase()),
        name: z.string().min(1).max(100),
        password: z.string().min(12).max(128),
        role: z.enum(['BUILDER', 'ADMIN', 'EDITOR']),
      })
      .strict()
      .parse(body);
    if (u.role === 'ADMIN' && b.role !== 'EDITOR') throw new ForbiddenException();
    const created = await this.db.user.create({
      data: { email: b.email, name: b.name, role: b.role, passwordHash: passwordHash(b.password) },
      select: { id: true, name: true, email: true, role: true, active: true },
    });
    return { data: created };
  }
  @Patch('admin/users/:id') async editUser(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const u = await this.security.user(req, ['BUILDER', 'ADMIN']);
    const target = await this.db.user.findUniqueOrThrow({ where: { id } });
    const b = z
      .object({ active: z.boolean().optional(), password: z.string().min(12).max(128).optional() })
      .strict()
      .parse(body);
    if (id === u.id && b.active === false) throw new BadRequestException('不可停用自己');
    if (u.role === 'ADMIN' && target.role !== 'EDITOR') throw new ForbiddenException();
    await this.db.$transaction([
      this.db.user.update({
        where: { id },
        data: {
          active: b.active,
          ...(b.password ? { passwordHash: passwordHash(b.password) } : {}),
        },
      }),
      this.db.session.deleteMany({ where: { userId: id } }),
    ]);
    return { data: { ok: true } };
  }
  pagination(query: Record<string, string>) {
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
    return { page, pageSize, skip: (page - 1) * pageSize };
  }
  @Get('admin/media') async media(@Query() query: Record<string, string>) {
    const { page, pageSize, skip } = this.pagination(query);
    const where: Prisma.MediaWhereInput = {
      archived: query.archived === 'true',
      ...(query.kind === 'image' ? { mime: { startsWith: 'image/' } } : {}),
      ...(query.search
        ? {
            OR: [
              { filename: { contains: query.search, mode: 'insensitive' } },
              { alt: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    return {
      data: await this.db.media.findMany({
        where,
        include: { _count: { select: { references: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip,
        take: pageSize,
      }),
      meta: { page, pageSize, total: await this.db.media.count({ where }) },
    };
  }
  @Get('admin/media/:id') async mediaMetadata(@Param('id') id: string) {
    return { data: await this.db.media.findUniqueOrThrow({ where: { id } }) };
  }
  @Get('admin/media/:id/usage') async mediaUsage(@Param('id') id: string) {
    const refs = await this.db.mediaReference.findMany({
      where: { mediaId: id },
      include: { translation: { include: { entry: { include: { model: true } } } } },
    });
    return {
      data: refs.map((ref) => ({
        entryId: ref.translation.entryId,
        locale: ref.translation.locale,
        model: ref.translation.entry.model.name,
        title: String((ref.translation.draft as any).data.title ?? ref.translation.slug),
        published: ref.published,
        archived: ref.translation.entry.archived,
      })),
    };
  }
  @Patch('admin/media/:id') async updateMedia(@Param('id') id: string, @Body() body: unknown) {
    const input = z
      .object({ alt: z.string().max(300).optional(), archived: z.boolean().optional() })
      .strict()
      .parse(body);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Media" WHERE id = ${id} FOR UPDATE`;
      if (input.archived && (await tx.mediaReference.count({ where: { mediaId: id } })))
        throw new BadRequestException('此素材仍被內容使用，請先移除引用');
      return { data: await tx.media.update({ where: { id }, data: input }) };
    });
  }
  @Post('admin/media')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  async upload(@UploadedFile() file: Express.Multer.File, @Body('alt') alt = '') {
    if (!file) throw new BadRequestException('請選擇檔案');
    const b = file.buffer;
    let mime = '';
    if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) mime = 'image/png';
    else if (b[0] === 255 && b[1] === 216 && b[2] === 255) mime = 'image/jpeg';
    else if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP')
      mime = 'image/webp';
    else if (b.subarray(0, 5).toString() === '%PDF-') mime = 'application/pdf';
    if (!mime || file.mimetype !== mime)
      throw new BadRequestException('只接受經驗證的 PNG、JPEG、WebP 或 PDF');
    const validatedAlt = z.string().max(300).parse(alt);
    const storageKey = randomUUID();
    await mkdir(settings.uploads, { recursive: true });
    await writeFile(join(settings.uploads, storageKey), b, { flag: 'wx' });
    const m = await this.db.media.create({
      data: {
        filename: file.originalname.slice(0, 200),
        storageKey,
        mime,
        size: file.size,
        alt: validatedAlt,
      },
    });
    return { data: m };
  }
  @Get('admin/media/:id/file') async privateFile(@Param('id') id: string, @Res() res: Response) {
    return this.sendMedia(id, res);
  }
  @Get('media/:id') async publicFile(
    @Param('id') id: string,
    @Query('preview') token: string | undefined,
    @Res() res: Response,
  ) {
    const p = token ? this.security.verifyPreview(token) : undefined;
    if (!(await this.content.mediaAllowed(id, p))) throw new NotFoundException();
    return this.sendMedia(id, res, true);
  }
  async sendMedia(id: string, res: Response, publicResource = false) {
    const m = await this.db.media.findUnique({ where: { id } });
    if (!m) throw new NotFoundException();
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', m.mime);
    res.setHeader(
      'Content-Disposition',
      `${m.mime === 'application/pdf' ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(m.filename)}`,
    );
    res.setHeader('Cross-Origin-Resource-Policy', publicResource ? 'cross-origin' : 'same-site');
    res.sendFile(m.storageKey, { root: settings.uploads, dotfiles: 'deny' });
  }
  @Get('admin/audit') async audit(@Req() req: Request) {
    await this.security.user(req, ['BUILDER']);
    return listAudit(this.db);
  }
}
