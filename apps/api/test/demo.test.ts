import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

test(
  'promotional fixtures: rebuild, repeatability and preservation of drafts',
  { timeout: 180000 },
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
    const uploads = await mkdtemp(join(tmpdir(), 'silver-demo-'));
    process.env.DATABASE_URL = `postgresql://postgres:postgres@${socket.getServerConn()}/postgres?connection_limit=1`;
    process.env.UPLOAD_DIR = uploads;
    process.env.SEED_EMAIL = 'demo-test@example.com';
    process.env.SEED_PASSWORD = 'isolated-demo-test-password';
    const { Database } = await import('../src/database');
    const { seed } = await import('../src/seed');
    const { populateDemo } = await import('../src/demo-seed');
    const { ContentService } = await import('../src/content.service');
    const db = new Database();
    try {
      await seed(db);
      const service = new ContentService(db);
      const siteFields = (
        (await db.contentModel.findUniqueOrThrow({ where: { key: 'site' } })).fields as any[]
      ).map((f) => f.key);
      for (const key of [
        'logo',
        'footer_note',
        'copyright',
        'default_theme',
        'show_theme_switcher',
        'theme_switcher_label',
      ])
        assert.ok(siteFields.includes(key), key);
      const actor = await db.user.findUniqueOrThrow({ where: { email: process.env.SEED_EMAIL } });
      for (const locale of ['zh-TW', 'en']) {
        for (const [type, total] of [
          ['products', 3],
          ['blog_posts', 3],
          ['services', 3],
          ['product_categories', 2],
          ['pages', 4],
        ] as const) {
          const result = await service.published(type, { locale });
          assert.equal(result.meta.total, total, `${type}/${locale}`);
        }
        const blog = (await service.published('pages', { locale, slug: 'blog' })).data[0];
        assert.ok(
          (blog.page as any).content.some(
            (b: any) => b.type === 'ContentList' && b.props.model === 'blog_posts',
          ),
        );
        assert.ok(
          !(blog.page as any).content.some(
            (b: any) => b.type === 'ContentList' && b.props.model === 'products',
          ),
        );
        const site = (await service.published('site', { locale })).data[0];
        assert.equal(site.data.email, 'hello@example.com');
        // New installs get the site settings fields and their initial values from the seed.
        assert.equal(site.data.default_theme, 'studio');
        assert.equal(site.data.show_theme_switcher, true);
      }
      assert.equal((await readdir(uploads)).length, 5);
      const media = await db.media.findMany();
      for (const m of media) {
        const bytes = await readFile(join(uploads, m.storageKey));
        assert.equal(bytes.length, m.size);
        assert.ok(await service.mediaAllowed(m.id));
      }
      const before = {
        translations: await db.translation.findMany({ orderBy: { id: 'asc' } }),
        revisions: await db.revision.count(),
        media: await db.media.count(),
      };
      await seed(db);
      assert.deepEqual(
        await db.translation.findMany({ orderBy: { id: 'asc' } }),
        before.translations,
      );
      assert.equal(await db.revision.count(), before.revisions);
      const repeat = await populateDemo(db, actor.id, true);
      assert.deepEqual(repeat.changes, []);
      assert.equal(await db.revision.count(), before.revisions);
      assert.equal(await db.media.count(), before.media);
      const product = await db.translation.findFirstOrThrow({
        where: { slug: 'balance', locale: 'zh-TW', entry: { model: { key: 'products' } } },
      });
      const old = product.draft as any;
      const draft = await service.save(
        'products',
        {
          locale: 'zh-TW',
          slug: old.slug,
          data: { ...old.data, summary: 'Do not publish my unfinished edit' },
          seo: old.seo,
          expectedRevision: product.revision,
        },
        actor.id,
        product.entryId,
      );
      const unrelated = await service.save(
        'pages',
        {
          locale: 'zh-TW',
          slug: 'private-work',
          data: { title: 'Private work' },
          expectedRevision: 0,
        },
        actor.id,
      );
      const unpublished = await db.translation.findFirstOrThrow({
        where: { slug: 'space-planning', locale: 'zh-TW' },
      });
      await service.publish(
        unpublished.entryId,
        { locale: 'zh-TW', expectedRevision: unpublished.revision },
        actor.id,
        true,
      );
      // Simulate an older published fixture, keeping the user's separate in-progress draft.
      await db.translation.update({
        where: { id: product.id },
        data: {
          published: { ...old, data: { ...old.data, summary: 'Old published description' } },
        },
      });
      await populateDemo(db, actor.id, true);
      const after = await db.translation.findUniqueOrThrow({ where: { id: product.id } });
      assert.deepEqual(after.draft, draft.data.draft);
      assert.equal((after.published as any).data.summary, old.data.summary);
      assert.equal(
        (await db.translation.findUniqueOrThrow({ where: { id: unrelated.data.id } })).published,
        null,
      );
      assert.deepEqual(
        (await db.translation.findUniqueOrThrow({ where: { id: unrelated.data.id } })).draft,
        unrelated.data.draft,
      );
      assert.equal(
        (await db.translation.findUniqueOrThrow({ where: { id: unpublished.id } })).published,
        null,
      );
      assert.equal((after.draft as any).data.summary, 'Do not publish my unfinished edit');
    } finally {
      await db.$disconnect();
      await socket.stop();
      await pg.close();
      await rm(uploads, { recursive: true, force: true });
    }
  },
);
