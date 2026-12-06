import { Prisma } from '@prisma/client';
import { Database } from './database';

// Resolve identities on the server, inside the same transaction as the operation.
export async function auditActor(tx: Prisma.TransactionClient, actorId: string) {
  if (actorId.startsWith('system:')) return { actorId, actorName: null, actorType: 'SYSTEM' };
  const user = await tx.user.findUnique({ where: { id: actorId }, select: { name: true } });
  return { actorId, actorName: user?.name ?? null, actorType: 'MEMBER' };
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
  return {
    data: rows.map((row) => {
      const type = row.actorType ?? (row.actorId.startsWith('system:') ? 'SYSTEM' : 'MEMBER');
      const member = type === 'MEMBER' ? members.get(row.actorId) : undefined;
      return {
        ...row,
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
