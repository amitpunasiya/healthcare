import Counter from '../models/Counter';
import { UserRole } from '../constants/enums';

/**
 * Returns role-based human-readable prefix
 */
export const getCarePulsePrefix = (role: UserRole | string): string => {
  const normalized = (role || '').toUpperCase();
  switch (normalized) {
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

/**
 * Atomically generates next sequential, race-condition free, unique CarePulse ID.
 * Examples: CP-CUS-000001, CP-PRV-000001, CP-LAB-000001
 */
export const getNextCarePulseId = async (role: UserRole | string): Promise<string> => {
  const prefix = getCarePulsePrefix(role);
  const counterKey = `carepulse_id_${(role || 'CUSTOMER').toUpperCase()}`;

  const counter = await Counter.findByIdAndUpdate(
    counterKey,
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const seq = counter?.seq || 1;
  const paddedNumber = String(seq).padStart(6, '0');
  return `${prefix}${paddedNumber}`;
};

/**
 * Atomically generates a globally unique Vitlojas Lab Employee ID.
 * Examples: VIT-LAB-0001, VIT-LAB-0002, VIT-LAB-0003
 */
export const getNextLabEmployeeId = async (): Promise<string> => {
  const counter = await Counter.findByIdAndUpdate(
    'vitlojas_lab_employee_id',
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  const seq = counter?.seq || 1;
  return `VIT-LAB-${String(seq).padStart(4, '0')}`;
};
