import { Prisma } from '@prisma/client';
import { Database } from './database';

// Resolve identities on the server, inside the same transaction as the operation.
export async function auditActor(tx: Prisma.TransactionClient, actorId: string) {
  if (actorId.startsWith('system:')) return { actorId, actorName: null, actorType: 'SYSTEM' };
  const user = await tx.user.findUnique({ where: { id: actorId }, select: { name: true } });
  return { actorId, actorName: user?.name ?? null, actorType: 'MEMBER' };
}

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');
/** Readable entry name (mirrors entryDisplayName in @silver/contracts): title, name, first text field, slug. */
export function entryName(
  translations: { locale: string; slug: string; draft: unknown }[],
  fields: { key: string; type: string; disabled?: boolean }[],
) {
  const ordered = [
    ...translations.filter((t) => t.locale === 'zh-TW'),
    ...translations.filter((t) => t.locale !== 'zh-TW'),
  ];
  for (const t of ordered) {
    const data = ((t.draft as any)?.data ?? {}) as Record<string, unknown>;
    const found =
      text(data.title) ||
      text(data.name) ||
      fields
        .filter((f) => f.type === 'text' && !f.disabled)
        .map((f) => text(data[f.key]))
        .find(Boolean);
    if (found) return found;
  }
  return ordered.find((t) => t.slug)?.slug ?? null;
}

/**
 * What an audit row is about, resolved in two batched lookups: content entries (by ID), content
 * models (by ID, or by key for `{model}.reorder`). Missing targets resolve to `kind: 'missing'`.
 */
async function auditSubjects(db: Database, ids: string[]) {
  const [entries, models] = ids.length
    ? await Promise.all([
        db.entry.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            model: { select: { key: true, name: true, fields: true } },
            translations: { select: { locale: true, slug: true, draft: true } },
          },
        }),
        db.contentModel.findMany({
          where: { OR: [{ id: { in: ids } }, { key: { in: ids } }] },
          select: { id: true, key: true, name: true },
        }),
      ])
    : [[], []];
  const subjects = new Map<
    string,
    { kind: 'entry' | 'model' | 'missing'; name: string | null; model: string | null }
  >();
  for (const m of models) {
    subjects.set(m.id, { kind: 'model', name: m.name, model: null });
    subjects.set(m.key, { kind: 'model', name: m.name, model: null });
  }
  for (const e of entries)
    subjects.set(e.id, {
      kind: 'entry',
      name: entryName(e.translations, (e.model.fields as any[]) ?? []),
      model: e.model.name,
    });
  return (id: string) => subjects.get(id) ?? { kind: 'missing' as const, name: null, model: null };
}

export async function listAudit(db: Database) {
  const rows = await db.audit.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 100,
  });
  const ids = [
    ...new Set(
      rows
        .filter(
          (r) =>
            (r.actorType ?? (r.actorId.startsWith('system:') ? 'SYSTEM' : 'MEMBER')) === 'MEMBER',
        )
        .map((r) => r.actorId),
    ),
  ];
  const users = ids.length
    ? await db.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true, active: true },
      })
    : [];
  const members = new Map(users.map((u) => [u.id, u]));
  const subject = await auditSubjects(db, [...new Set(rows.map((r) => r.subjectId))]);
  return {
    data: rows.map((row) => {
      const type = row.actorType ?? (row.actorId.startsWith('system:') ? 'SYSTEM' : 'MEMBER');
      const member = type === 'MEMBER' ? members.get(row.actorId) : undefined;
      return {
        ...row,
        subject: subject(row.subjectId),
        actor: {
          type,
          name: type === 'SYSTEM' ? '系統作業' : (row.actorName ?? member?.name ?? '未知成員'),
          currentName: member?.name ?? null,
          nameSource:
            type === 'SYSTEM'
              ? 'SYSTEM'
              : row.actorName !== null
                ? 'SNAPSHOT'
                : member
                  ? 'CURRENT'
                  : 'UNKNOWN',
          status:
            type === 'SYSTEM'
              ? 'SYSTEM'
              : !member
                ? 'MISSING'
                : member.active
                  ? 'ACTIVE'
                  : 'INACTIVE',
        },
      };
    }),
  };
}
