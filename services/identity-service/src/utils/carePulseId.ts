import { PrismaClient, UserRole } from '@prisma/client';

export const getVitlojasPrefix = (role: UserRole | string): string => {
  switch (String(role || '').toUpperCase()) {
    case UserRole.CUSTOMER:
      return 'CP-CUS-';
    case UserRole.PROVIDER:
      return 'CP-PRV-';
    case UserRole.LAB:
      return 'CP-LAB-';
    case UserRole.LAB_EMPLOYEE:
      return 'VIT-LAB-';
    case UserRole.CLINIC:
      return 'CP-CLN-';
    case UserRole.ADMIN:
      return 'CP-ADM-';
    default:
      return 'CP-USR-';
  }
};

type TxLike = Pick<PrismaClient, 'idCounter'>;

/**
 * Generates an atomic, race-free sequential CarePulse / Vitlojas ID in PostgreSQL `id_counters`.
 */
export async function nextCarePulseId(tx: TxLike, role: UserRole | string): Promise<string> {
  const normalizedRole = String(role || 'CUSTOMER').toUpperCase();
  const key = `carepulse_id_${normalizedRole}`;
  const counter = await tx.idCounter.upsert({
    where: { key },
    create: { key, seq: 1 },
    update: { seq: { increment: 1 } },
  });
  const padLength = normalizedRole === UserRole.LAB_EMPLOYEE ? 4 : 6;
  return `${getVitlojasPrefix(normalizedRole)}${String(counter.seq).padStart(padLength, '0')}`;
}
