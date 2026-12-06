import { spawnSync } from 'node:child_process';
import { mkdirSync, openSync, closeSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
const [mode, directory, ...flags] = process.argv.slice(2);
if (!['backup', 'restore'].includes(mode) || !directory)
  throw new Error(
    'Usage: node scripts/backup.mjs backup|restore DIRECTORY [--env-file .env] [--confirm-restore]',
  );
const envIndex = flags.indexOf('--env-file');
const env = envIndex >= 0 ? flags[envIndex + 1] : '.env';
const folder = resolve(directory);
const args = ['compose', '--env-file', env];
function docker(extra, io = {}) {
  const r = spawnSync('docker', [...args, ...extra], {
    stdio: ['inherit', 'inherit', 'inherit'],
    ...io,
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`docker ${extra[0]} failed (${r.status})`);
}
const files = ['database.dump', 'media.tar.gz'];
const checksum = (name) =>
  createHash('sha256')
    .update(readFileSync(join(folder, name)))
    .digest('hex');
if (mode === 'backup') {
  if (existsSync(folder))
    throw new Error('Choose a new backup directory to avoid overwriting a backup.');
  mkdirSync(folder, { recursive: true });
  docker(['stop', 'proxy', 'web', 'admin', 'api']);
  try {
    for (const [name, command] of [
      ['database.dump', ['exec', '-T', 'db', 'pg_dump', '-U', 'silver', '-d', 'silver', '-Fc']],
      [
        'media.tar.gz',
        ['run', '--rm', '--no-deps', '-T', 'api', 'tar', '-C', '/data', '-czf', '-', 'uploads'],
      ],
    ]) {
      const fd = openSync(join(folder, name), 'wx');
      try {
        docker(command, { stdio: ['ignore', fd, 'inherit'] });
      } finally {
        closeSync(fd);
      }
    }
    writeFileSync(
      join(folder, 'manifest.json'),
      JSON.stringify(
        {
          format: 1,
          createdAt: new Date().toISOString(),
          release:
            process.env.SILVER_VERSION ??
            readFileSync(resolve(env), 'utf8').match(/^SILVER_VERSION=(.+)$/m)?.[1].trim() ??
            '1.0.0',
          sha256: Object.fromEntries(files.map((f) => [f, checksum(f)])),
        },
        null,
        2,
      ),
      { flag: 'wx' },
    );
  } finally {
    docker(['up', '-d', '--no-deps', 'api', 'web', 'admin', 'proxy']);
  }
  console.log('Backup completed: ' + folder);
} else {
  if (!flags.includes('--confirm-restore'))
    throw new Error(
      'Restore replaces the target database. Pass --confirm-restore only for the intended deployment.',
    );
  const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'));
  if (manifest.format !== 1) throw new Error('Unsupported backup format');
  for (const f of files)
    if (checksum(f) !== manifest.sha256[f]) throw new Error('Checksum mismatch: ' + f);
  docker(['stop', 'proxy', 'web', 'admin', 'api']);
  docker(['up', '-d', '--wait', 'db']);
  let fd = openSync(join(folder, 'database.dump'), 'r');
  try {
    docker(
      [
        'exec',
        '-T',
        'db',
        'pg_restore',
        '-U',
        'silver',
        '-d',
        'silver',
        '--clean',
        '--if-exists',
        '--exit-on-error',
        '--single-transaction',
      ],
      { stdio: [fd, 'inherit', 'inherit'] },
    );
  } finally {
    closeSync(fd);
  }
  fd = openSync(join(folder, 'media.tar.gz'), 'r');
  try {
    docker(['run', '--rm', '--no-deps', '-T', 'api', 'tar', '-C', '/data', '-xzf', '-'], {
      stdio: [fd, 'inherit', 'inherit'],
    });
  } finally {
    closeSync(fd);
  }
  docker(['up', '-d', '--no-deps', 'api', 'web', 'admin', 'proxy']);
  console.log('Restore completed. Check /api/v1/health and verify the website.');
}
