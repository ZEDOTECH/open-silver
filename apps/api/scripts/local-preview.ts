import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
async function main() {
  const root = resolve(process.cwd(), '../../.local');
  await mkdir(root, { recursive: true });
  const pg = await PGlite.create(resolve(root, 'database'));
  const exists = await pg.query('SELECT to_regclass(\'public."User"\') AS name');
  if (!(exists.rows[0] as any).name)
    await pg.exec(await readFile('prisma/migrations/202610250001_init/migration.sql', 'utf8'));
  const orderColumn = await pg.query(
    "SELECT 1 FROM information_schema.columns WHERE table_name = 'Entry' AND column_name = 'sortOrder'",
  );
  if (!orderColumn.rows.length)
    await pg.exec(
      await readFile('prisma/migrations/202610250002_page_order/migration.sql', 'utf8'),
    );
  const integrity = await pg.query('SELECT to_regclass(\'public."SiteState"\') AS name');
  if (!(integrity.rows[0] as any).name) {
    const backup = resolve(root, 'backups', `before-integrity-${Date.now()}.pglite`);
    await mkdir(resolve(root, 'backups'), { recursive: true });
    await writeFile(backup, Buffer.from(await (await pg.dumpDataDir()).arrayBuffer()), {
      flag: 'wx',
    });
    console.log('Pre-migration snapshot saved: ' + backup);
    await pg.exec(await readFile('prisma/migrations/202610250003_integrity/migration.sql', 'utf8'));
  }
  const auditActor = await pg.query(
    "SELECT 1 FROM information_schema.columns WHERE table_name = 'Audit' AND column_name = 'actorName'",
  );
  if (!auditActor.rows.length) {
    const backup = resolve(root, 'backups', `before-audit-actor-${Date.now()}.pglite`);
    await mkdir(resolve(root, 'backups'), { recursive: true });
    await writeFile(backup, Buffer.from(await (await pg.dumpDataDir()).arrayBuffer()), {
      flag: 'wx',
    });
    console.log('Pre-migration snapshot saved: ' + backup);
    await pg.exec(
      await readFile('prisma/migrations/202610270001_audit_actor/migration.sql', 'utf8'),
    );
  }
  const socket = new PGLiteSocketServer({
    db: pg,
    port: 55432,
    host: '127.0.0.1',
    maxConnections: 4,
  });
  await socket.start();
  process.env.DATABASE_URL =
    'postgresql://postgres:postgres@127.0.0.1:55432/postgres?connection_limit=1&pgbouncer=true&statement_cache_size=0';
  process.env.SESSION_SECRET = process.env.SESSION_SECRET ?? randomBytes(32).toString('hex');
  process.env.UPLOAD_DIR = resolve(root, 'uploads');
  process.env.SEED_EMAIL = process.env.SEED_EMAIL ?? 'builder@silver.local';
  process.env.SEED_PASSWORD = process.env.SEED_PASSWORD ?? randomBytes(18).toString('base64url');
  const { Database } = await import('../src/database');
  const { seed } = await import('../src/seed');
  const { createApp } = await import('../src/main');
  const db = new Database();
  const existing = await db.user.findUnique({ where: { email: process.env.SEED_EMAIL } });
  await seed(db);
  await db.$disconnect();
  const app = await createApp();
  await app.listen(4000, '127.0.0.1');
  console.log('Local API ready: http://localhost:4000');
  console.log('Account: ' + process.env.SEED_EMAIL);
  console.log(
    existing
      ? 'Existing account preserved; use its original password.'
      : 'Initial local password: ' + process.env.SEED_PASSWORD,
  );
  const stop = async () => {
    await app.close();
    await socket.stop();
    await pg.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
