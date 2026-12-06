import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, readdir, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { createHash, createHmac } from 'node:crypto';

test(
  'HTTP API: permissions, snapshots, schema safety, preview, media and restore',
  { timeout: 180000 },
  async (t) => {
    const pg = await PGlite.create();
    await pg.exec(
      await readFile(
        join(process.cwd(), 'prisma/migrations/202610250001_init/migration.sql'),
        'utf8',
      ),
    );
    await pg.exec(
      await readFile(
        join(process.cwd(), 'prisma/migrations/202610250002_page_order/migration.sql'),
        'utf8',
      ),
    );
    await pg.exec(
      await readFile(
        join(process.cwd(), 'prisma/migrations/202610250003_integrity/migration.sql'),
        'utf8',
      ),
    );
    await pg.exec(
      await readFile(
        join(process.cwd(), 'prisma/migrations/202610270001_audit_actor/migration.sql'),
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
    const directory = await mkdtemp(join(tmpdir(), 'silver-integration-'));
    const uploads = join(directory, '.local', 'uploads');
    await mkdir(uploads, { recursive: true });
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@' + socket.getServerConn() + '/postgres?connection_limit=1';
    process.env.SESSION_SECRET = 'integration-test-secret-with-at-least-32-characters';
    process.env.ADMIN_ORIGIN = 'http://localhost:5173';
    process.env.WEB_ORIGIN = 'http://localhost:3000';
    process.env.UPLOAD_DIR = uploads;
    process.env.COOKIE_SECURE = 'false';
    const { createApp } = await import('../src/main');
    const { Database } = await import('../src/database');
    const { passwordHash } = await import('../src/security');
    const app = await createApp();
    await app.listen(0, '127.0.0.1');
    const db = app.get(Database);
    const base = await app.getUrl();
    let cookie = '',
      csrf = '';
    async function request(
      path: string,
      method = 'GET',
      body?: unknown,
      auth = true,
      extra: Record<string, string> = {},
    ) {
      const r = await fetch(base + '/api/v1/' + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          ...(auth ? { Cookie: cookie, 'X-CSRF-Token': csrf } : {}),
          ...extra,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: r.status, data: await r.json(), headers: r.headers };
    }
    try {
      for (const [role, email] of [
        ['BUILDER', 'builder@test.example'],
        ['ADMIN', 'admin@test.example'],
        ['EDITOR', 'editor@test.example'],
      ])
        await db.user.create({
          data: { name: role, role, email, passwordHash: passwordHash('correct-password-123') },
        });
      const beforeLogin = Date.now();
      const login = await request(
        'admin/login',
        'POST',
        { email: 'builder@test.example', password: 'correct-password-123' },
        false,
      );
      const afterLogin = Date.now();
      assert.equal(login.status, 201);
      cookie = login.headers.get('set-cookie')!.split(';')[0];
      assert.match(login.headers.get('set-cookie')!, /(?:^|;\s*)Max-Age=2592000(?:;|$)/i);
      const token = cookie.slice('silver_session='.length);
      const session = await db.session.findUniqueOrThrow({
        where: { id: createHash('sha256').update(token).digest('hex') },
      });
      const thirtyDays = 30 * 24 * 60 * 60 * 1000;
      assert.ok(session.expiresAt.getTime() >= beforeLogin + thirtyDays);
      assert.ok(session.expiresAt.getTime() <= afterLogin + thirtyDays);
      csrf = login.data.data.csrf;
      const builderCookie = cookie,
        builderCsrf = csrf;
      await t.test(
        'audit identities preserve snapshots, resolve legacy records and retain permissions',
        async () => {
          const { ContentService } = await import('../src/content.service');
          const service = app.get(ContentService);
          const member = await db.user.create({
            data: {
              name: '同名成員',
              email: 'audit-member@test.example',
              role: 'EDITOR',
              passwordHash: 'unused',
            },
          });
          const twin = await db.user.create({
            data: {
              name: '同名成員',
              email: 'audit-twin@test.example',
              role: 'EDITOR',
              passwordHash: 'unused',
            },
          });
          const modelIds: string[] = [];
          const entryIds: string[] = [];
          const legacy = await db.audit.create({
            data: { actorId: member.id, action: 'legacy.fixture', subjectId: 'audit-fixture' },
          });
          const missing = await db.audit.create({
            data: {
              actorId: 'deleted-member',
              action: 'legacy.fixture',
              subjectId: 'audit-fixture',
            },
          });
          await db.audit.create({
            data: { actorId: twin.id, action: 'legacy.fixture', subjectId: 'audit-fixture' },
          });
          await db.audit.create({
            data: {
              actorId: 'system:legacy',
              action: 'legacy.fixture',
              subjectId: 'audit-fixture',
            },
          });
          try {
            const saved = await service.saveModel(
              {
                definition: {
                  key: 'audit_fixture',
                  name: 'Audit fixture',
                  fields: [{ key: 'headline', label: '標語', type: 'text' }],
                },
                expectedVersion: 0,
              },
              member.id,
            );
            modelIds.push(saved.data.id);
            const system = await service.saveModel(
              {
                definition: { key: 'audit_system_fixture', name: 'System fixture', fields: [] },
                expectedVersion: 0,
              },
              'system:test',
            );
            modelIds.push(system.data.id);
            const entry = await service.save(
              'audit_fixture',
              {
                locale: 'zh-TW',
                slug: 'audit-entry',
                data: { headline: '稽核測試內容' },
                expectedRevision: 0,
              },
              member.id,
            );
            entryIds.push(entry.data.entryId);
            const snapshot = await db.audit.findFirstOrThrow({
              where: { subjectId: saved.data.id },
            });
            assert.equal(snapshot.actorName, '同名成員');
            assert.equal(snapshot.actorType, 'MEMBER');
            await db.user.update({
              where: { id: member.id },
              data: { name: '改名後成員', active: false },
            });
            const response = await request('admin/audit');
            assert.equal(response.status, 200);
            const rows = response.data.data;
            const historical = rows.find((r: any) => r.id === snapshot.id);
            assert.equal(historical.actor.name, '同名成員');
            assert.equal(historical.actor.currentName, '改名後成員');
            assert.equal(historical.actor.status, 'INACTIVE');
            assert.equal(historical.actor.nameSource, 'SNAPSHOT');
            const old = rows.find((r: any) => r.id === legacy.id);
            assert.equal(old.actor.name, '改名後成員');
            assert.equal(old.actorName, null);
            assert.equal(old.actor.nameSource, 'CURRENT');
            assert.equal(rows.find((r: any) => r.actorId === twin.id).actor.name, '同名成員');
            assert.equal(rows.find((r: any) => r.id === missing.id).actor.name, '未知成員');
            assert.equal(rows.find((r: any) => r.id === missing.id).actor.status, 'MISSING');
            // Subjects resolve to readable names in one batch; vanished targets say so.
            assert.deepEqual(historical.subject, {
              kind: 'model',
              name: 'Audit fixture',
              model: null,
            });
            assert.deepEqual(
              rows.find(
                (r: any) => r.subjectId === entry.data.entryId && r.action === 'content.save',
              ).subject,
              { kind: 'entry', name: '稽核測試內容', model: 'Audit fixture' },
            );
            assert.equal(rows.find((r: any) => r.id === missing.id).subject.kind, 'missing');
            assert.equal(rows.find((r: any) => r.id === missing.id).subject.name, null);
            for (const id of ['system:test', 'system:legacy']) {
              const row = rows.find((r: any) => r.actorId === id);
              assert.equal(row.actor.name, '系統作業');
              assert.equal(row.actor.type, 'SYSTEM');
            }
            await db.user.delete({ where: { id: member.id } });
            const afterDelete = (await request('admin/audit')).data.data.find(
              (r: any) => r.id === snapshot.id,
            );
            assert.equal(afterDelete.actor.name, '同名成員');
            assert.equal(afterDelete.actor.status, 'MISSING');
            assert.equal((await request('admin/audit', 'GET', undefined, false)).status, 401);
            for (const role of ['admin', 'editor']) {
              const login = await request(
                'admin/login',
                'POST',
                { email: role + '@test.example', password: 'correct-password-123' },
                false,
              );
              const denied = await request('admin/audit', 'GET', undefined, false, {
                Cookie: login.headers.get('set-cookie')!.split(';')[0],
              });
              assert.equal(denied.status, 403);
            }
          } finally {
            await db.audit.deleteMany({
              where: {
                OR: [
                  { subjectId: 'audit-fixture' },
                  { subjectId: { in: modelIds } },
                  { subjectId: { in: entryIds } },
                ],
              },
            });
            const translations = await db.translation.findMany({
              where: { entryId: { in: entryIds } },
              select: { id: true },
            });
            await db.revision.deleteMany({
              where: { translationId: { in: translations.map((t) => t.id) } },
            });
            await db.translation.deleteMany({ where: { entryId: { in: entryIds } } });
            await db.entry.deleteMany({ where: { id: { in: entryIds } } });
            await db.modelVersion.deleteMany({ where: { modelId: { in: modelIds } } });
            await db.contentModel.deleteMany({ where: { id: { in: modelIds } } });
            await db.user.deleteMany({ where: { id: { in: [member.id, twin.id] } } });
          }
        },
      );
      await t.test(
        'field help text is saved with the model and kept out of public schemas',
        async () => {
          const definition = {
            key: 'help_fixture',
            name: 'Help fixture',
            fields: [
              { key: 'title', label: '標題', type: 'text', help: '  建議 30 字以內  ' },
              { key: 'note', label: '備註', type: 'text', help: '' },
            ],
          };
          const tooLong = await request('admin/models', 'POST', {
            definition: {
              ...definition,
              fields: [{ key: 'title', label: '標題', type: 'text', help: 'x'.repeat(201) }],
            },
            expectedVersion: 0,
          });
          assert.equal(tooLong.status, 400);
          const created = await request('admin/models', 'POST', { definition, expectedVersion: 0 });
          assert.equal(created.status, 201);
          try {
            const saved = (await request('admin/models')).data.data.find(
              (m: any) => m.key === 'help_fixture',
            );
            assert.equal(saved.fields[0].help, '建議 30 字以內');
            assert.ok(!saved.fields[1].help);
            const updated = await request('admin/models/' + saved.id, 'PUT', {
              definition: {
                ...definition,
                fields: [{ ...definition.fields[0], help: '新的說明' }, definition.fields[1]],
              },
              expectedVersion: saved.version,
            });
            assert.equal(updated.status, 200);
            const reread = (await request('admin/models')).data.data.find(
              (m: any) => m.key === 'help_fixture',
            );
            assert.equal(reread.fields[0].help, '新的說明');
            const schema = await request('schemas/help_fixture', 'GET', undefined, false);
            assert.equal(schema.status, 200);
            assert.equal('help' in schema.data.data.fields[0], false);
            const schemas = await request('schemas', 'GET', undefined, false);
            assert.ok(
              schemas.data.data
                .find((m: any) => m.key === 'help_fixture')
                .fields.every((f: any) => !('help' in f)),
            );
          } finally {
            const id = created.data.data.id;
            await db.audit.deleteMany({ where: { subjectId: id } });
            await db.modelVersion.deleteMany({ where: { modelId: id } });
            await db.contentModel.deleteMany({ where: { id } });
          }
        },
      );
      await t.test(
        'Scalar docs use local assets, a nonced CSP and the generated OpenAPI contract',
        async () => {
          const response = await fetch(base + '/api/docs');
          assert.equal(response.status, 200);
          const html = await response.text();
          assert.ok(html.includes('Silver · API 文件'));
          assert.ok(html.includes('/api/docs/assets/standalone.js'));
          assert.ok(html.includes('/api/openapi.json'));
          assert.ok(!html.includes('SwaggerUIBundle'));
          assert.ok(!html.includes('cdn.jsdelivr.net'));
          const nonce = html.match(/nonce="([^"]+)"/)?.[1];
          assert.ok(nonce);
          assert.ok(response.headers.get('content-security-policy')?.includes(`'nonce-${nonce}'`));
          const asset = await fetch(base + '/api/docs/assets/standalone.js', { method: 'HEAD' });
          assert.equal(asset.status, 200);
          assert.ok(Number(asset.headers.get('content-length')) > 100000);
          const spec = await (await fetch(base + '/api/openapi.json')).json();
          assert.ok(spec.paths['/api/v1/site/structure'].get.responses['200'].content);
          assert.ok(spec.paths['/api/v1/content/{type}'].get.responses['200'].content);
          assert.ok(spec.paths['/api/v1/inquiries'].post.requestBody);
          assert.ok(
            Object.keys(spec.paths).every(
              (path) => !path.includes('/admin/') && !path.endsWith('/preview'),
            ),
          );
          assert.ok(!spec.components.securitySchemes);
        },
      );
      await t.test(
        'Scalar origin can sign in and use CSRF; arbitrary origins remain blocked',
        async () => {
          const signIn = await request(
            'admin/login',
            'POST',
            { email: 'builder@test.example', password: 'correct-password-123' },
            false,
            { Origin: 'http://localhost:4000' },
          );
          assert.equal(signIn.status, 201);
          const signOut = await request('admin/logout', 'POST', undefined, false, {
            Origin: 'http://localhost:4000',
            Cookie: signIn.headers.get('set-cookie')!.split(';')[0],
            'X-CSRF-Token': signIn.data.data.csrf,
          });
          assert.equal(signOut.status, 201);
          assert.equal(
            (
              await request(
                'admin/login',
                'POST',
                { email: 'builder@test.example', password: 'correct-password-123' },
                false,
                { Origin: 'https://untrusted.example' },
              )
            ).status,
            403,
          );
          assert.equal(
            (
              await request('admin/models', 'POST', {}, true, {
                Origin: 'https://untrusted.example',
              })
            ).status,
            403,
          );
        },
      );
      await t.test(
        'sign-in sets a readable editor hint cookie; sign-out and stale sessions clear it',
        async () => {
          const signIn = await request(
            'admin/login',
            'POST',
            { email: 'builder@test.example', password: 'correct-password-123' },
            false,
          );
          assert.equal(signIn.status, 201);
          const set = signIn.headers.getSetCookie();
          const session = set.find((c) => c.startsWith('silver_session='))!;
          const hint = set.find((c) => c.startsWith('silver_editor='))!;
          assert.ok(session && hint);
          // The hint is readable by the public site's script but carries no secret.
          assert.match(hint, /^silver_editor=1;/);
          assert.doesNotMatch(hint, /HttpOnly/i);
          assert.match(session, /HttpOnly/i);
          // Same lifetime, path and SameSite as the session.
          for (const c of [session, hint]) {
            assert.match(c, /(?:^|;\s*)Max-Age=2592000(?:;|$)/i);
            assert.match(c, /(?:^|;\s*)Path=\/(?:;|$)/i);
            assert.match(c, /(?:^|;\s*)SameSite=Lax(?:;|$)/i);
          }
          const sessionCookie = session.split(';')[0];
          // The public site verifies the hint with a credentialed GET from its own origin.
          const me = await request('admin/me', 'GET', undefined, false, {
            Origin: 'http://localhost:3000',
            Cookie: sessionCookie + '; silver_editor=1',
          });
          assert.equal(me.status, 200);
          assert.equal(me.headers.get('access-control-allow-origin'), 'http://localhost:3000');
          assert.equal(me.headers.get('access-control-allow-credentials'), 'true');
          assert.deepEqual(me.headers.getSetCookie(), []);
          const signOut = await request('admin/logout', 'POST', undefined, false, {
            Cookie: sessionCookie,
            'X-CSRF-Token': signIn.data.data.csrf,
          });
          assert.equal(signOut.status, 201);
          const cleared = signOut.headers.getSetCookie();
          for (const name of ['silver_session', 'silver_editor']) {
            const c = cleared.find((value) => value.startsWith(name + '='));
            assert.ok(c, name + ' is cleared');
            assert.match(c!, /Expires=Thu, 01 Jan 1970/i);
            assert.match(c!, /(?:^|;\s*)Path=\/(?:;|$)/i);
          }
          // A signed-out (or expired) session asking "who am I" also drops the stale cookies.
          const stale = await request('admin/me', 'GET', undefined, false, {
            Cookie: sessionCookie + '; silver_editor=1',
          });
          assert.equal(stale.status, 401);
          assert.ok(
            stale.headers
              .getSetCookie()
              .some((c) => c.startsWith('silver_editor=;') && /Expires=Thu, 01 Jan 1970/i.test(c)),
          );
        },
      );
      await t.test('case-insensitive routing cannot bypass authentication', async () => {
        assert.equal((await request('ADMIN/models', 'GET', undefined, false)).status, 401);
        assert.equal((await request('ADMIN/media', 'GET', undefined, false)).status, 401);
      });
      await t.test('anonymous access and CSRF are blocked', async () => {
        assert.equal((await request('admin/models', 'GET', undefined, false)).status, 401);
        assert.equal((await request('admin/inquiries', 'GET', undefined, false)).status, 401);
        assert.equal(
          (await request('admin/models', 'POST', {}, true, { 'X-CSRF-Token': 'invalid' })).status,
          403,
        );
      });
      const definition = {
        key: 'cases',
        name: '案例',
        singleton: false,
        fields: [
          {
            key: 'title',
            label: '標題',
            type: 'text',
            required: true,
            public: true,
            filterable: true,
          },
          { key: 'secret', label: '內部備註', type: 'text', public: false },
          { key: 'image', label: '圖片', type: 'image', public: true },
        ],
      };
      const m = await request('admin/models', 'POST', { definition, expectedVersion: 0 });
      assert.equal(m.status, 201, JSON.stringify(m.data));
      let created = await request('admin/content/cases', 'POST', {
        locale: 'zh-TW',
        slug: 'first',
        data: { title: '已發布標題', secret: 'private' },
        expectedRevision: 0,
      });
      assert.equal(created.status, 201, JSON.stringify(created.data));
      const id = created.data.data.entryId;
      await t.test('drafts are private and publication projects public fields', async () => {
        assert.equal((await request('content/cases')).data.meta.total, 0);
        const p = await request(`admin/entries/${id}/publish`, 'POST', {
          locale: 'zh-TW',
          expectedRevision: 1,
        });
        assert.equal(p.status, 201, JSON.stringify(p.data));
        const r = await request('content/cases');
        assert.equal(r.data.data[0].data.title, '已發布標題');
        assert.equal(r.data.data[0].data.secret, undefined);
        assert.equal((await request('content/cases?locale=en')).data.meta.total, 0);
      });
      await t.test('draft edits preserve published snapshot and reject stale writes', async () => {
        const r = await request('admin/content/cases/' + id, 'PUT', {
          locale: 'zh-TW',
          slug: 'changed',
          data: { title: '草稿標題', secret: 'private' },
          expectedRevision: 2,
        });
        assert.equal(r.status, 200, JSON.stringify(r.data));
        assert.equal((await request('content/cases')).data.data[0].slug, 'first');
        assert.equal((await request('content/cases')).data.data[0].data.title, '已發布標題');
        assert.equal(
          (
            await request('admin/content/cases/' + id, 'PUT', {
              locale: 'zh-TW',
              slug: 'wrong',
              data: { title: 'lost' },
              expectedRevision: 2,
            })
          ).status,
          409,
        );
      });
      await t.test('model changes preserve contract and report incompatible records', async () => {
        assert.equal(
          (
            await request('admin/models/' + m.data.data.id, 'PUT', {
              definition: {
                ...definition,
                fields: [
                  ...definition.fields,
                  { key: 'extra', label: '額外', type: 'text', required: true },
                ],
              },
              expectedVersion: 1,
            })
          ).status,
          400,
        );
        const ok = await request('admin/models/' + m.data.data.id, 'PUT', {
          definition: {
            ...definition,
            fields: [...definition.fields, { key: 'extra', label: '額外', type: 'text' }],
          },
          expectedVersion: 1,
        });
        assert.equal(ok.status, 200, JSON.stringify(ok.data));
        assert.equal(
          (
            await request('admin/models/' + m.data.data.id, 'PUT', {
              definition: { ...definition, key: 'renamed' },
              expectedVersion: 2,
            })
          ).status,
          400,
        );
      });
      await t.test('preview is scoped, signed and never cached', async () => {
        const r = await request(`admin/entries/${id}/preview`, 'POST', { locale: 'zh-TW' });
        const p = await request('preview?token=' + r.data.data.token);
        assert.equal(p.status, 200);
        assert.equal(p.data.data.id, id);
        assert.equal(p.data.data.data.title, '草稿標題');
        assert.match(p.headers.get('cache-control')!, /no-store/);
        assert.equal((await request('preview?token=' + r.data.data.token + 'bad')).status, 401);
      });
      await t.test('roles cannot mutate models or read restricted inboxes', async () => {
        const r = await request(
          'admin/login',
          'POST',
          { email: 'editor@test.example', password: 'correct-password-123' },
          false,
        );
        cookie = r.headers.get('set-cookie')!.split(';')[0];
        csrf = r.data.data.csrf;
        assert.equal(
          (
            await request('admin/models', 'POST', {
              definition: { ...definition, key: 'forbidden' },
              expectedVersion: 0,
            })
          ).status,
          403,
        );
        assert.equal((await request('admin/inquiries')).status, 403);
        const admin = await request(
          'admin/login',
          'POST',
          { email: 'admin@test.example', password: 'correct-password-123' },
          false,
        );
        cookie = admin.headers.get('set-cookie')!.split(';')[0];
        csrf = admin.data.data.csrf;
        assert.equal(
          (
            await request('admin/models', 'POST', {
              definition: { ...definition, key: 'forbidden' },
              expectedVersion: 0,
            })
          ).status,
          403,
        );
        cookie = builderCookie;
        csrf = builderCsrf;
      });
      let mediaId = '';
      await t.test('expired preview credentials are rejected', async () => {
        const p = Buffer.from(
          JSON.stringify({ entryId: id, locale: 'zh-TW', exp: Date.now() - 1000 }),
        ).toString('base64url');
        const sig = createHmac('sha256', process.env.SESSION_SECRET!).update(p).digest('base64url');
        assert.equal((await request('preview?token=' + p + '.' + sig)).status, 401);
      });
      await t.test(
        'uploaded files remain private until publication and revoke on unpublish',
        async () => {
          const body = new FormData();
          body.append(
            'file',
            new Blob(
              [
                Buffer.from(
                  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=',
                  'base64',
                ),
              ],
              { type: 'image/png' },
            ),
            'test.png',
          );
          const r = await fetch(base + '/api/v1/admin/media', {
            method: 'POST',
            headers: { Cookie: cookie, 'X-CSRF-Token': csrf, Origin: 'http://localhost:5173' },
            body,
          });
          assert.equal(r.status, 201);
          mediaId = (await r.json()).data.id;
          assert.equal((await fetch(base + '/api/v1/media/' + mediaId)).status, 404);
          const saved = await request('admin/content/cases/' + id, 'PUT', {
            locale: 'zh-TW',
            slug: 'first',
            data: { title: '圖文內容', image: mediaId },
            expectedRevision: 3,
          });
          assert.equal(saved.status, 200, JSON.stringify(saved.data));
          await request(`admin/entries/${id}/publish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: 4,
          });
          const publicImage = await fetch(base + '/api/v1/media/' + mediaId);
          assert.equal(publicImage.status, 200);
          assert.match(publicImage.headers.get('cache-control')!, /no-store/);
          assert.equal(publicImage.headers.get('cross-origin-resource-policy'), 'cross-origin');
          const privateImage = await fetch(base + '/api/v1/admin/media/' + mediaId + '/file', {
            headers: { Cookie: cookie },
          });
          assert.equal(privateImage.status, 200);
          assert.equal(privateImage.headers.get('cross-origin-resource-policy'), 'same-site');
          await request(`admin/entries/${id}/unpublish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: 5,
          });
          assert.equal((await fetch(base + '/api/v1/media/' + mediaId)).status, 404);
          assert.equal((await request('content/cases')).data.meta.total, 0);
        },
      );
      await t.test(
        'service page images stay private until published and work in scoped preview',
        async () => {
          const model = await request('admin/models', 'POST', {
            definition: {
              key: 'services',
              name: '服務',
              fields: [
                { key: 'title', label: '標題', type: 'text' },
                { key: 'body', label: '內容', type: 'richtext' },
              ],
            },
            expectedVersion: 0,
          });
          assert.equal(model.status, 201);
          const page = {
            schemaVersion: 1,
            root: { props: { brand: 'forest', font: 'sans' } },
            content: [
              { type: 'Image', props: { id: 'cover', image: mediaId, alt: '封面' } },
              { type: 'RichText', props: { id: 'body', html: '<p>原有內容</p>' } },
              {
                type: 'Gallery',
                props: { id: 'gallery', title: '作品', images: [{ image: mediaId, alt: '作品' }] },
              },
            ],
          };
          const saved = await request('admin/content/services', 'POST', {
            locale: 'zh-TW',
            slug: 'demo',
            data: { title: '服務', body: '<p>原有內容</p>' },
            page,
            expectedRevision: 0,
          });
          assert.equal(saved.status, 201, JSON.stringify(saved.data));
          const serviceId = saved.data.data.entryId;
          assert.equal((await fetch(base + '/api/v1/media/' + mediaId)).status, 404);
          const preview = await request(`admin/entries/${serviceId}/preview`, 'POST', {
            locale: 'zh-TW',
          });
          const token = preview.data.data.token;
          const previewData = await request(
            'preview?token=' + encodeURIComponent(token),
            'GET',
            undefined,
            false,
          );
          assert.deepEqual(previewData.data.data.page, page);
          assert.equal(
            (
              await fetch(
                base + '/api/v1/media/' + mediaId + '?preview=' + encodeURIComponent(token),
              )
            ).status,
            200,
          );
          const published = await request(`admin/entries/${serviceId}/publish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: 1,
          });
          assert.equal(published.status, 201);
          assert.deepEqual(
            (await request(`content/services/${serviceId}`, 'GET', undefined, false)).data.data
              .page,
            page,
          );
          assert.equal((await fetch(base + '/api/v1/media/' + mediaId)).status, 200);
          await request(`admin/entries/${serviceId}/unpublish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: 2,
          });
          assert.equal((await fetch(base + '/api/v1/media/' + mediaId)).status, 404);
        },
      );
      await t.test('published relations do not expose unpublished targets', async () => {
        const rel = await request('admin/models', 'POST', {
          definition: {
            key: 'links',
            name: '關聯',
            fields: [
              { key: 'title', label: '標題', type: 'text' },
              { key: 'target', label: '對象', type: 'relation', target: 'cases', public: true },
            ],
          },
          expectedVersion: 0,
        });
        assert.equal(rel.status, 201);
        const row = await request('admin/content/links', 'POST', {
          locale: 'zh-TW',
          slug: 'link',
          data: { title: 'link', target: id },
          expectedRevision: 0,
        });
        await request(`admin/entries/${row.data.data.entryId}/publish`, 'POST', {
          locale: 'zh-TW',
          expectedRevision: 1,
        });
        assert.equal((await request('content/links')).data.data[0].data.target, null);
      });
      await t.test('simultaneous edits accept exactly one revision', async () => {
        const edits = await Promise.all(
          ['A', 'B'].map((title) =>
            request('admin/content/cases/' + id, 'PUT', {
              locale: 'zh-TW',
              slug: 'first',
              data: { title },
              expectedRevision: 6,
            }),
          ),
        );
        assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
      });
      await t.test('page JSON round-trips and rejects unsafe links', async () => {
        await request('admin/models', 'POST', {
          definition: {
            key: 'pages',
            name: '頁面',
            fields: [{ key: 'title', label: '標題', type: 'text' }],
          },
          expectedVersion: 0,
        });
        const page = {
          schemaVersion: 1,
          root: { props: { brand: 'forest', font: 'sans' } },
          content: [
            {
              type: 'Columns',
              props: {
                id: 'cols',
                ratio: 'equal',
                left: [
                  {
                    type: 'Button',
                    props: { id: 'button', label: 'Read', href: '/content/cases' },
                  },
                ],
                right: [],
              },
            },
          ],
        };
        const r = await request('admin/content/pages', 'POST', {
          locale: 'zh-TW',
          slug: 'home',
          data: { title: 'Home' },
          page,
          expectedRevision: 0,
        });
        assert.equal(r.status, 201, JSON.stringify(r.data));
        await request(`admin/entries/${r.data.data.entryId}/publish`, 'POST', {
          locale: 'zh-TW',
          expectedRevision: 1,
        });
        assert.deepEqual((await request('pages?path=home')).data.data[0].page, page);
      });
      await t.test(
        'page order persists, appends new pages and rejects stale or invalid requests',
        async () => {
          const second = await request('admin/content/pages', 'POST', {
            locale: 'zh-TW',
            slug: 'about',
            data: { title: 'About' },
            expectedRevision: 0,
          });
          assert.equal(second.status, 201);
          await request(`admin/entries/${second.data.data.entryId}/publish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: 1,
          });
          const before = (await request('admin/content/pages')).data.data.map((e: any) => e.id);
          assert.equal(before.at(-1), second.data.data.entryId);
          const ids = [...before].reverse();
          assert.equal(
            (await request('admin/pages/order', 'POST', { ids, expectedIds: before }, false))
              .status,
            401,
          );
          assert.equal(
            (
              await request('admin/pages/order', 'POST', { ids, expectedIds: before }, true, {
                'X-CSRF-Token': 'invalid',
              })
            ).status,
            403,
          );
          assert.equal(
            (
              await request('admin/pages/order', 'POST', {
                ids: [before[0], before[0]],
                expectedIds: before,
              })
            ).status,
            400,
          );
          assert.equal(
            (
              await request('admin/pages/order', 'POST', {
                ids: [id, before[0]],
                expectedIds: before,
              })
            ).status,
            400,
          );
          assert.equal(
            (await request('admin/pages/order', 'POST', { ids, expectedIds: before })).status,
            201,
          );
          assert.deepEqual(
            (await request('admin/content/pages')).data.data.map((e: any) => e.id),
            ids,
          );
          assert.deepEqual(
            (await request('content/pages')).data.data.map((e: any) => e.id),
            ids,
          );
          assert.equal(
            (await request('admin/pages/order', 'POST', { ids: before, expectedIds: before }))
              .status,
            409,
          );
          assert.ok(await db.audit.findFirst({ where: { action: 'pages.reorder' } }));
        },
      );
      await t.test('inquiries use a private inbox and honeypot discards spam', async () => {
        assert.equal(
          (
            await request(
              'inquiries',
              'POST',
              {
                name: 'Test',
                email: 'visitor@example.com',
                message: 'Interested in your services',
                website: '',
              },
              false,
            )
          ).status,
          201,
        );
        await request(
          'inquiries',
          'POST',
          { name: 'Bot', email: 'bot@example.com', message: 'spam spam', website: 'spam' },
          false,
        );
        const inbox = await request('admin/inquiries');
        assert.equal(inbox.data.data.length, 1);
      });
      await t.test('archived content restores as a draft and requires publication', async () => {
        const created = await request('admin/content/cases', 'POST', {
          locale: 'zh-TW',
          slug: 'restore-case',
          data: { title: 'Restore me' },
          expectedRevision: 0,
        });
        assert.equal(created.status, 201);
        const restoredId = created.data.data.entryId;
        assert.equal(
          (
            await request(`admin/entries/${restoredId}/publish`, 'POST', {
              locale: 'zh-TW',
              expectedRevision: 1,
            })
          ).status,
          201,
        );
        assert.equal((await request(`admin/entries/${restoredId}/archive`, 'POST')).status, 201);
        assert.equal((await request(`content/cases/${restoredId}`)).status, 404);
        assert.equal((await request(`admin/entries/${restoredId}/restore`, 'POST')).status, 201);
        assert.equal((await request(`content/cases/${restoredId}`)).status, 404);
        const translation = await db.translation.findFirstOrThrow({
          where: { entryId: restoredId },
        });
        assert.equal(
          (
            await request(`admin/entries/${restoredId}/publish`, 'POST', {
              locale: 'zh-TW',
              expectedRevision: translation.revision,
            })
          ).status,
          201,
        );
        assert.equal((await request(`content/cases/${restoredId}`)).status, 200);
      });
      await t.test(
        'disabled fields reject writes and legacy richtext is cleaned on re-enable',
        async () => {
          const definition = {
            key: 'secure_articles',
            name: '安全文章',
            nameEn: 'Secure articles',
            fields: [
              { key: 'title', label: 'Title', type: 'text' },
              { key: 'body', label: 'Body', type: 'richtext', disabled: true },
            ],
          };
          const model = await request('admin/models', 'POST', { definition, expectedVersion: 0 });
          assert.equal(model.status, 201);
          assert.equal(
            (
              await request('admin/content/secure_articles', 'POST', {
                locale: 'zh-TW',
                slug: 'blocked',
                data: { body: '<img src=x onerror="alert(1)">' },
                expectedRevision: 0,
              })
            ).status,
            400,
          );
          const saved = await request('admin/content/secure_articles', 'POST', {
            locale: 'zh-TW',
            slug: 'legacy',
            data: { title: 'Legacy' },
            expectedRevision: 0,
          });
          const legacy = {
            ...saved.data.data.draft,
            data: { title: 'Legacy', body: '<p>Safe</p><img src=x onerror="alert(1)">' },
          };
          await db.translation.update({
            where: { id: saved.data.data.id },
            data: { draft: legacy, published: legacy },
          });
          const enabled = {
            ...definition,
            fields: definition.fields.map((f) => ({ ...f, disabled: false })),
          };
          assert.equal(
            (
              await request('admin/models/' + model.data.data.id, 'PUT', {
                definition: enabled,
                expectedVersion: 1,
              })
            ).status,
            200,
          );
          const result = await request('content/secure_articles/' + saved.data.data.entryId);
          assert.equal(result.data.data.data.body, '<p>Safe</p>');
          const stored = await db.translation.findUniqueOrThrow({
            where: { id: saved.data.data.id },
          });
          assert.equal((stored.published as any).data.body, '<p>Safe</p>');
          assert.equal(
            (await request('schemas/secure_articles')).data.data.nameEn,
            'Secure articles',
          );
        },
      );
      await t.test(
        'page routing, stable navigation targets, whole-menu order and lightweight versions',
        async () => {
          for (const slug of ['content/cases', 'preview', '/about', 'about/'])
            assert.equal(
              (
                await request('admin/content/pages', 'POST', {
                  locale: 'zh-TW',
                  slug,
                  data: { title: 'Blocked' },
                  expectedRevision: 0,
                })
              ).status,
              400,
            );
          const page = await request('admin/content/pages', 'POST', {
            locale: 'zh-TW',
            slug: 'review-about',
            data: { title: 'Review about' },
            expectedRevision: 0,
          });
          const pageId = page.data.data.entryId;
          await request(`admin/entries/${pageId}/publish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: 1,
          });
          await request('admin/models', 'POST', {
            expectedVersion: 0,
            definition: {
              key: 'navigation',
              name: '導覽',
              fields: [
                { key: 'title', label: 'Title', type: 'text' },
                { key: 'url', label: 'URL', type: 'text' },
              ],
            },
          });
          const links: string[] = [];
          for (const [slug, navigation, url] of [
            ['review-about', { kind: 'page', pageId }, '/review-about'],
            ['review-news', { kind: 'collection', model: 'cases' }, '/content/cases'],
            [
              'review-external',
              { kind: 'external', url: 'https://example.com' },
              'https://example.com',
            ],
          ] as const) {
            const nav = await request('admin/content/navigation', 'POST', {
              locale: 'zh-TW',
              slug,
              data: { title: slug, url },
              navigation,
              expectedRevision: 0,
            });
            assert.equal(nav.status, 201, JSON.stringify(nav.data));
            links.push(nav.data.data.entryId);
            assert.equal(
              (
                await request(`admin/entries/${nav.data.data.entryId}/publish`, 'POST', {
                  locale: 'zh-TW',
                  expectedRevision: 1,
                })
              ).status,
              201,
            );
          }
          const legacy = await request('admin/content/navigation', 'POST', {
            locale: 'zh-TW',
            slug: 'legacy-about',
            data: { title: 'Legacy', url: '/review-about' },
            expectedRevision: 0,
          });
          const legacyId = legacy.data.data.entryId;
          await request(`admin/entries/${legacyId}/publish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: 1,
          });
          const { WebsiteService } = await import('../src/website.service');
          await app.get(WebsiteService).initializeLegacyTargets();
          const upgraded = await db.translation.findFirstOrThrow({ where: { entryId: legacyId } });
          assert.deepEqual((upgraded.published as any).navigation, { kind: 'page', pageId });
          const upgradedOrder = (await request('site/structure')).data.data.navigation.map(
            (n: any) => n.id,
          );
          assert.deepEqual(upgradedOrder, [legacyId, ...[...links].reverse()]);
          await app.get(WebsiteService).initializeLegacyTargets();
          assert.equal(
            (await db.translation.findUniqueOrThrow({ where: { id: upgraded.id } })).revision,
            upgraded.revision,
          );
          const first = await request('site/structure');
          assert.ok(!JSON.stringify(first.data).includes('schemaVersion'));
          assert.equal(
            (await request('site/structure?version=' + first.data.data.version)).data.data
              .unchanged,
            true,
          );
          const renamed = await request('admin/content/pages/' + pageId, 'PUT', {
            locale: 'zh-TW',
            slug: 'review-renamed',
            data: { title: 'Renamed' },
            expectedRevision: 2,
          });
          await request(`admin/entries/${pageId}/publish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: renamed.data.data.revision,
          });
          const after = await request('site/structure');
          assert.equal(
            after.data.data.navigation.find((n: any) => n.id === links[0]).url,
            '/review-renamed',
          );
          assert.ok(after.data.data.version > first.data.data.version);
          assert.equal((await request('pages?path=review-about')).data.redirect, '/review-renamed');
          const order = (await request('admin/content/navigation')).data.data.map((e: any) => e.id);
          const reordered = [...order].reverse();
          assert.equal(
            (
              await request('admin/navigation/order', 'POST', {
                ids: reordered,
                expectedIds: order,
              })
            ).status,
            201,
          );
          assert.deepEqual(
            (await request('site/structure')).data.data.navigation.map((n: any) => n.id),
            reordered,
          );
          const t = await db.translation.findFirstOrThrow({ where: { entryId: pageId } });
          await request(`admin/entries/${pageId}/unpublish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: t.revision,
          });
          assert.ok(
            !(await request('site/structure')).data.data.navigation.some(
              (n: any) => n.id === links[0],
            ),
          );
          assert.equal((await request('content/navigation?locale=en')).data.meta.total, 0);
          assert.equal(
            (await request('admin/navigation/order', 'POST', { ids: order, expectedIds: order }))
              .status,
            409,
          );
        },
      );
      await t.test(
        'model changes report broken page mappings and preview lists can use published media',
        async () => {
          const definition = {
            key: 'mapped_articles',
            name: '映射文章',
            fields: [
              { key: 'title', label: 'Title', type: 'text' },
              { key: 'summary', label: 'Summary', type: 'text' },
              { key: 'image', label: 'Image', type: 'image' },
            ],
          };
          const model = await request('admin/models', 'POST', { definition, expectedVersion: 0 });
          const article = await request('admin/content/mapped_articles', 'POST', {
            locale: 'zh-TW',
            slug: 'mapped',
            data: { title: 'Mapped', image: mediaId },
            expectedRevision: 0,
          });
          await request(`admin/entries/${article.data.data.entryId}/publish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: 1,
          });
          const page = await request('admin/content/pages', 'POST', {
            locale: 'zh-TW',
            slug: 'mapped-page',
            data: { title: 'Mapped page' },
            expectedRevision: 0,
            page: {
              schemaVersion: 1,
              root: { props: {} },
              content: [
                {
                  type: 'ContentList',
                  props: {
                    id: 'mapped-list',
                    title: 'List',
                    model: 'mapped_articles',
                    titleField: 'title',
                    summaryField: 'summary',
                    imageField: 'image',
                    linkField: '',
                    limit: 3,
                  },
                },
              ],
            },
          });
          assert.equal(page.status, 201, JSON.stringify(page.data));
          const preview = await request(`admin/entries/${page.data.data.entryId}/preview`, 'POST', {
            locale: 'zh-TW',
          });
          assert.equal(
            (await fetch(base + '/api/v1/media/' + mediaId + '?preview=' + preview.data.data.token))
              .status,
            200,
          );
          const changed = await request('admin/models/' + model.data.data.id, 'PUT', {
            expectedVersion: 1,
            definition: {
              ...definition,
              fields: definition.fields.map((f) => ({ ...f, public: f.key !== 'summary' })),
            },
          });
          assert.equal(changed.status, 400);
          assert.ok(
            changed.data.error.details.some((detail: string) =>
              detail.includes(page.data.data.entryId),
            ),
          );
          assert.equal(
            (await request('admin/media/' + mediaId, 'PATCH', { archived: true })).status,
            400,
          );
          assert.equal(
            (await request('admin/media/' + mediaId, 'PATCH', { alt: 'A sample image' })).status,
            200,
          );
          assert.ok(
            (await request(`admin/media/${mediaId}/usage`)).data.data.some((u: any) => u.published),
          );
        },
      );
      await t.test(
        'revision restore updates only drafts and administrator queries paginate',
        async () => {
          const saved = await request('admin/content/pages', 'POST', {
            locale: 'zh-TW',
            slug: 'revision-page',
            data: { title: 'Original' },
            expectedRevision: 0,
          });
          const pageId = saved.data.data.entryId;
          await request(`admin/entries/${pageId}/publish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: 1,
          });
          await request('admin/content/pages/' + pageId, 'PUT', {
            locale: 'zh-TW',
            slug: 'revision-page',
            data: { title: 'Draft changed' },
            expectedRevision: 2,
          });
          const history = await request(`admin/entries/${pageId}/revisions?locale=zh-TW`);
          assert.equal(history.data.data[0].revision, 3);
          const restored = await request(`admin/entries/${pageId}/revisions/1/restore`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: 3,
          });
          assert.equal(restored.status, 201);
          assert.equal(restored.data.data.draft.data.title, 'Original');
          assert.equal(
            (await request('pages?path=revision-page')).data.data[0].data.title,
            'Original',
          );
          assert.equal(
            (
              await request(`admin/entries/${pageId}/revisions/1/restore`, 'POST', {
                locale: 'zh-TW',
                expectedRevision: 3,
              })
            ).status,
            409,
          );
          const paged = await request('admin/content/pages?page=2&pageSize=1');
          assert.equal(paged.data.data.length, 1);
          assert.ok(paged.data.meta.total > 1);
          assert.equal((await request('admin/media?pageSize=0')).status, 400);
          assert.equal((await request('admin/inquiries?page=1&pageSize=1')).data.meta.total, 1);
          const dashboard = await request('admin/dashboard');
          assert.ok(dashboard.data.data.total >= 1);
          assert.ok(dashboard.data.data.recent.length >= 1);
          assert.ok(dashboard.data.data.recent.length <= 5);
          assert.ok(
            dashboard.data.data.recent.every(
              (e: any) => !['site', 'navigation'].includes(e.model.key) && !e.archived,
            ),
          );
          assert.ok(
            dashboard.data.data.recent.every(
              (e: any) => typeof e.translations[0].status === 'string',
            ),
          );
          assert.ok(Array.isArray(dashboard.data.data.pending));
          assert.ok(dashboard.data.data.pending.length <= Math.min(5, dashboard.data.data.drafts));
          assert.ok(
            dashboard.data.data.pending.every((e: any) =>
              e.translations.some((t: any) => t.status === 'draft' || t.status === 'changed'),
            ),
          );
          assert.equal(
            dashboard.data.data.unreadInquiries,
            await db.inquiry.count({ where: { status: 'NEW' } }),
          );
        },
      );
      await t.test(
        'own password changes require the current password and preserve the current session',
        async () => {
          assert.equal(
            (
              await request('admin/password', 'POST', {
                currentPassword: 'wrong',
                newPassword: 'updated-password-123',
              })
            ).status,
            403,
          );
          assert.equal(
            (
              await request('admin/password', 'POST', {
                currentPassword: 'correct-password-123',
                newPassword: 'updated-password-123',
              })
            ).status,
            201,
          );
          assert.equal((await request('admin/me')).status, 200);
          assert.equal(
            (
              await request(
                'admin/login',
                'POST',
                { email: 'builder@test.example', password: 'correct-password-123' },
                false,
              )
            ).status,
            401,
          );
          assert.equal(
            (
              await request(
                'admin/login',
                'POST',
                { email: 'builder@test.example', password: 'updated-password-123' },
                false,
              )
            ).status,
            201,
          );
        },
      );
      await t.test(
        'preview tokens unlock only their own entry and locale draft on the public routes',
        async () => {
          const model = await request('admin/models', 'POST', {
            expectedVersion: 0,
            definition: {
              key: 'preview_cases',
              name: '預覽案例',
              fields: [{ key: 'title', label: '標題', type: 'text', required: true, public: true }],
            },
          });
          assert.equal(model.status, 201, JSON.stringify(model.data));
          const create = async (slug: string, title: string, type = 'preview_cases') => {
            const r = await request('admin/content/' + type, 'POST', {
              locale: 'zh-TW',
              slug,
              data: { title },
              expectedRevision: 0,
            });
            assert.equal(r.status, 201, JSON.stringify(r.data));
            return r.data.data.entryId as string;
          };
          const edit = async (entryId: string, slug: string, title: string, revision: number) => {
            const r = await request('admin/content/preview_cases/' + entryId, 'PUT', {
              locale: 'zh-TW',
              slug,
              data: { title },
              expectedRevision: revision,
            });
            assert.equal(r.status, 200, JSON.stringify(r.data));
          };
          const publish = async (entryId: string, revision: number) =>
            assert.equal(
              (
                await request(`admin/entries/${entryId}/publish`, 'POST', {
                  locale: 'zh-TW',
                  expectedRevision: revision,
                })
              ).status,
              201,
            );
          // A: published, then edited (draft differs). B: the same. C: never published.
          const a = await create('a', 'A 線上');
          await publish(a, 1);
          await edit(a, 'a', 'A 草稿', 2);
          const b = await create('b', 'B 線上');
          await publish(b, 1);
          await edit(b, 'b', 'B 草稿', 2);
          const c = await create('c', 'C 草稿');
          const sign = async (entryId: string, locale = 'zh-TW') => {
            const r = await request(`admin/entries/${entryId}/preview`, 'POST', { locale });
            assert.equal(r.status, 201, JSON.stringify(r.data));
            assert.equal(r.data.data.expiresIn, 1800);
            return r.data.data.token as string;
          };
          const tokenA = await sign(a);
          const exp = JSON.parse(Buffer.from(tokenA.split('.')[0], 'base64url').toString()).exp;
          assert.ok(exp > Date.now() + 29 * 60000 && exp <= Date.now() + 30 * 60000);
          const detail = (entryId: string, token?: string, locale = 'zh-TW') =>
            request(
              `content/preview_cases/${entryId}?locale=${locale}` +
                (token === undefined ? '' : '&preview=' + encodeURIComponent(token)),
              'GET',
              undefined,
              false,
            );

          const draft = await detail(a, tokenA);
          assert.equal(draft.status, 200);
          assert.equal(draft.data.data.data.title, 'A 草稿');
          assert.ok(Date.parse(draft.data.preview.expiresAt) > Date.now());
          assert.match(draft.headers.get('cache-control')!, /no-store/);
          assert.equal(draft.headers.get('referrer-policy'), 'no-referrer');
          // Without a token the same route stays on the published version.
          const live = await detail(a);
          assert.equal(live.data.data.data.title, 'A 線上');
          assert.equal(live.data.preview, undefined);
          // The token never unlocks another entry, another locale or another model's route.
          const other = await detail(b, tokenA);
          assert.equal(other.status, 200);
          assert.equal(other.data.data.data.title, 'B 線上');
          assert.equal(other.data.preview, undefined);
          assert.match(other.headers.get('cache-control')!, /no-store/);
          assert.equal((await detail(a, tokenA, 'en')).status, 404);
          assert.equal(
            (
              await request(
                `content/cases/${a}?locale=zh-TW&preview=${encodeURIComponent(tokenA)}`,
                'GET',
                undefined,
                false,
              )
            ).status,
            404,
          );
          // Invalid or expired tokens fall back to the published version (404 without one).
          const bad = await detail(a, tokenA + 'x');
          assert.equal(bad.data.data.data.title, 'A 線上');
          assert.equal(bad.data.preview, undefined);
          assert.equal((await detail(a, 'garbage')).data.data.data.title, 'A 線上');
          const expiredPayload = Buffer.from(
            JSON.stringify({ entryId: a, locale: 'zh-TW', exp: Date.now() - 1000 }),
          ).toString('base64url');
          const expired =
            expiredPayload +
            '.' +
            createHmac('sha256', process.env.SESSION_SECRET!)
              .update(expiredPayload)
              .digest('base64url');
          assert.equal((await detail(a, expired)).data.data.data.title, 'A 線上');
          const tokenC = await sign(c);
          assert.equal((await detail(c)).status, 404);
          assert.equal((await detail(c, tokenC)).data.data.data.title, 'C 草稿');
          assert.equal((await detail(c, tokenA)).status, 404);
          const expiredCPayload = Buffer.from(
            JSON.stringify({ entryId: c, locale: 'zh-TW', exp: Date.now() - 1000 }),
          ).toString('base64url');
          const expiredC =
            expiredCPayload +
            '.' +
            createHmac('sha256', process.env.SESSION_SECRET!)
              .update(expiredCPayload)
              .digest('base64url');
          assert.equal((await detail(c, expiredC)).status, 404);

          // Pages: the token unlocks the page draft at the draft's own path only.
          const livePage = await create('preview-live-page', '線上頁面', 'pages');
          await publish(livePage, 1);
          const page = await create('preview-draft-page', '草稿頁面', 'pages');
          const tokenPage = await sign(page);
          const pages = (path: string, token?: string) =>
            request(
              `pages?locale=zh-TW&path=${encodeURIComponent(path)}` +
                (token === undefined ? '' : '&preview=' + encodeURIComponent(token)),
              'GET',
              undefined,
              false,
            );
          assert.equal((await pages('preview-draft-page')).data.data.length, 0);
          const pageDraft = await pages('preview-draft-page', tokenPage);
          assert.equal(pageDraft.data.data[0].id, page);
          assert.equal(pageDraft.data.data[0].data.title, '草稿頁面');
          assert.ok(pageDraft.data.preview.expiresAt);
          assert.match(pageDraft.headers.get('cache-control')!, /no-store/);
          assert.equal((await pages('preview-draft-page', tokenA)).data.data.length, 0);
          assert.equal((await pages('preview-draft-page', tokenPage + 'x')).data.data.length, 0);
          const elsewhere = await pages('preview-live-page', tokenPage);
          assert.equal(elsewhere.data.data[0].data.title, '線上頁面');
          assert.equal(elsewhere.data.preview, undefined);
          // Public responses without a preview token are unchanged.
          assert.equal((await pages('preview-live-page')).data.preview, undefined);

          // Legacy /preview still resolves the token (the web app redirects it to the real URL).
          const legacy = await request('preview?token=' + encodeURIComponent(tokenA));
          assert.equal(legacy.data.data.id, a);
          assert.equal(legacy.data.data.slug, 'a');
        },
      );
      await t.test(
        'admin responses report per-locale publication status and unpublished changes',
        async () => {
          const ids = Object.fromEntries(
            (await request('admin/content/preview_cases?pageSize=100')).data.data.map((e: any) => [
              e.translations[0].draft.data.title,
              e,
            ]),
          );
          const a = ids['A 草稿'],
            c = ids['C 草稿'];
          assert.equal(a.translations[0].status, 'changed');
          assert.equal(a.translations[0].hasUnpublishedChanges, true);
          assert.ok(a.translations[0].publishedAt);
          assert.equal(c.translations[0].status, 'draft');
          assert.equal(c.translations[0].hasUnpublishedChanges, false);
          // Publishing makes the draft live; the publish and detail responses agree.
          const published = await request(`admin/entries/${a.id}/publish`, 'POST', {
            locale: 'zh-TW',
            expectedRevision: a.translations[0].revision,
          });
          assert.equal(published.status, 201);
          assert.equal(published.data.data.status, 'published');
          const entry = (await request('admin/content/preview_cases/' + a.id)).data.data;
          assert.equal(entry.translations[0].status, 'published');
          assert.equal(entry.translations[0].hasUnpublishedChanges, false);
          // Saving an edit reports the unpublished change immediately.
          const saved = await request('admin/content/preview_cases/' + a.id, 'PUT', {
            locale: 'zh-TW',
            slug: 'a',
            data: { title: 'A 再次修改' },
            expectedRevision: entry.translations[0].revision,
          });
          assert.equal(saved.data.data.status, 'changed');
          // Saving a draft identical to the live version is not an unpublished change.
          const reverted = await request('admin/content/preview_cases/' + a.id, 'PUT', {
            locale: 'zh-TW',
            slug: 'a',
            data: { title: 'A 草稿' },
            expectedRevision: saved.data.data.revision,
          });
          assert.equal(reverted.data.data.status, 'published');
          // Archiving applies to every locale.
          assert.equal((await request(`admin/entries/${c.id}/archive`, 'POST')).status, 201);
          const archived = (await request('admin/content/preview_cases?archived=true')).data.data;
          assert.equal(archived.find((e: any) => e.id === c.id).translations[0].status, 'archived');
          // Website structure exposes the same status for pages.
          const structure = (await request('admin/site-structure')).data.data;
          const draftPage = structure.pages.find(
            (p: any) => p.translations[0].draft.slug === 'preview-draft-page',
          );
          assert.equal(draftPage.translations[0].status, 'draft');
          const livePage = structure.pages.find(
            (p: any) => p.translations[0].draft.slug === 'preview-live-page',
          );
          assert.equal(livePage.translations[0].status, 'published');
        },
      );
      await t.test(
        'database snapshot restores users, content, media metadata and pages',
        async () => {
          await db.$disconnect();
          const snapshot = await pg.dumpDataDir();
          const restored = await PGlite.create({ loadDataDir: snapshot });
          try {
            const result = await restored.query<{ count: number }>(
              'SELECT COUNT(*)::int AS count FROM "User"',
            );
            assert.equal(result.rows[0].count, 3);
            const media = await restored.query('SELECT id FROM "Media"');
            assert.equal(media.rows.length, 1);
            const translations = await restored.query(
              'SELECT id FROM "Translation" WHERE published IS NOT NULL',
            );
            assert.ok(translations.rows.length >= 2);
            assert.equal((await readdir(uploads)).length, 1);
          } finally {
            await restored.close();
          }
        },
      );
    } finally {
      await app.close();
      await socket.stop();
      await pg.close();
      await rm(directory, { recursive: true, force: true });
    }
  },
);
