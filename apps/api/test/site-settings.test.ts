import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

test(
  'startup upgrade adds the new site settings fields once, without touching existing values',
  { timeout: 120000 },
  async () => {
    const pg = await PGlite.create();
    for (const migration of [
      '202610250001_init',
      '202610250002_page_order',
      '202610250003_integrity',
      '202610270001_audit_actor',
    ])
      await pg.exec(
        await readFile(
          join(process.cwd(), 'prisma/migrations', migration, 'migration.sql'),
          'utf8',
        ),
      );
    const socket = new PGLiteSocketServer({
      db: pg,
      port: 0,
      host: '127.0.0.1',
      maxConnections: 1,
    });
    await socket.start();
    process.env.DATABASE_URL = `postgresql://postgres:postgres@${socket.getServerConn()}/postgres?connection_limit=1`;
    process.env.UPLOAD_DIR = await mkdtemp(join(tmpdir(), 'silver-site-settings-'));
    const { Database } = await import('../src/database');
    const { ContentService } = await import('../src/content.service');
    const { SITE_SETTINGS_FIELDS } = await import('../src/site-settings');
    const db = new Database();
    try {
      const service = new ContentService(db);
      const user = await db.user.create({
        data: {
          email: 'upgrade@example.test',
          name: 'Builder',
          role: 'BUILDER',
          passwordHash: 'x',
        },
      });
      const text = (key: string, label: string) => ({ key, label, type: 'text', public: true });
      // A deployment created before the new fields existed; one of them was already added by hand.
      const legacy = await service.saveModel(
        {
          definition: {
            key: 'site',
            name: '公司與網站設定',
            singleton: true,
            fields: [
              text('title', '企業名稱'),
              text('tagline', '品牌標語'),
              text('footer_note', '我自己的頁尾欄位'),
            ],
          },
          expectedVersion: 0,
        },
        user.id,
      );
      const values = { zh: { title: '舊公司', footer_note: '自訂頁尾' }, en: { title: 'Old Co' } };
      const saved = await service.save(
        'site',
        { locale: 'zh-TW', slug: 'company', data: values.zh, expectedRevision: 0 },
        user.id,
      );
      const entryId = saved.data.entryId;
      await service.publish(entryId, { locale: 'zh-TW', expectedRevision: 1 }, user.id);
      // The English translation has an unpublished draft only.
      await service.save(
        'site',
        { locale: 'en', slug: 'company', data: values.en, expectedRevision: 0 },
        user.id,
        entryId,
      );
      const before = await db.translation.findMany({
        where: { entryId },
        orderBy: { locale: 'asc' },
      });

      await service.initializeSiteSettings();
      const model = await db.contentModel.findUniqueOrThrow({ where: { id: legacy.data.id } });
      const keys = (model.fields as any[]).map((f) => f.key);
      assert.deepEqual(keys, [
        'title',
        'tagline',
        'footer_note',
        ...SITE_SETTINGS_FIELDS.map((f) => f.key).filter((k) => k !== 'footer_note'),
      ]);
      // The hand-made field keeps its own definition.
      assert.equal((model.fields as any[])[2].label, '我自己的頁尾欄位');
      assert.equal(model.version, legacy.data.version + 1);
      const types = Object.fromEntries((model.fields as any[]).map((f) => [f.key, f.type]));
      assert.equal(types.logo, 'image');
      assert.equal(types.default_theme, 'select');
      assert.equal(types.show_theme_switcher, 'boolean');
      const history = await db.modelVersion.findMany({ where: { modelId: model.id } });
      assert.equal(history.length, 2);

      const after = await db.translation.findMany({
        where: { entryId },
        orderBy: { locale: 'asc' },
      });
      const initial = { default_theme: 'studio', show_theme_switcher: true };
      const [en, zh] = after;
      assert.deepEqual((zh.draft as any).data, { ...values.zh, ...initial });
      assert.deepEqual((zh.published as any).data, { ...values.zh, ...initial });
      assert.deepEqual((en.draft as any).data, { ...values.en, ...initial });
      assert.equal(en.published, null);
      // Everything else in the snapshots is unchanged, and so is the publication state.
      assert.deepEqual(
        { ...(zh.draft as any), data: null },
        { ...(before[1].draft as any), data: null },
      );
      assert.deepEqual(zh.draft, zh.published);
      assert.equal(zh.revision, before[1].revision + 1);
      const site = (await service.published('site', { locale: 'zh-TW' })).data[0];
      assert.equal(site.data.footer_note, '自訂頁尾');
      assert.equal(site.data.show_theme_switcher, true);

      // Idempotent: a second start changes nothing.
      await service.initializeSiteSettings();
      const again = await db.contentModel.findUniqueOrThrow({ where: { id: model.id } });
      assert.equal(again.version, model.version);
      assert.deepEqual(again.fields, model.fields);
      assert.deepEqual(
        await db.translation.findMany({ where: { entryId }, orderBy: { locale: 'asc' } }),
        after,
      );

      // Values set later (including "off") survive further starts.
      const edited = await service.save(
        'site',
        {
          locale: 'zh-TW',
          slug: 'company',
          data: { ...(zh.draft as any).data, show_theme_switcher: false, default_theme: 'signal' },
          expectedRevision: zh.revision,
        },
        user.id,
        entryId,
      );
      await service.initializeSiteSettings();
      const kept = await db.translation.findUniqueOrThrow({ where: { id: edited.data.id } });
      assert.equal((kept.draft as any).data.show_theme_switcher, false);
      assert.equal((kept.draft as any).data.default_theme, 'signal');
      assert.equal(kept.revision, edited.data.revision);
      const audits = await db.audit.findMany({
        where: { actorId: 'system:site-settings-upgrade' },
      });
      assert.equal(audits.length, 1);
    } finally {
      await db.$disconnect();
      await socket.stop();
      await pg.close();
    }
  },
);
