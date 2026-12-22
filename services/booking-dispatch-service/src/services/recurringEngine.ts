import {
  BookingPlan,
  BookingSource,
  BookingStatus,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import { generateStartOtp, toNum } from '../utils/bookingUtils';

export interface GenerateRecurringVisitsInput {
  parentBooking: {
    id: string;
    bookingNumber: string;
    bookingSource: BookingSource;
    createdById: string;
    customerId: string;
    customerCarePulseId: string | null;
    customerDetails: any;
    providerId: string | null;
    assignedProviderId: string | null;
    assignedProfessional: any;
    clinicId: string | null;
    labId: string | null;
    labOwnerUserId: string | null;
    serviceCategoryId: string;
    serviceId: string;
    serviceMode: any;
    engagementType: any;
    bookingPlan: BookingPlan;
    planType: BookingPlan;
    bookingFor: any;
    patientType: any;
    preferredProviderGender: any;
    serviceAddress: any;
    bookingDate: string;
    startTime: string;
    endTime: string;
    totalAmount: any;
    perVisitPrice: any;
    discountFee: any;
    discountPercent: any;
    platformCommission: any;
    providerAmount: any;
    commissionType: string;
    commissionRate: any;
    pricingRules: any;
    policySnapshot: any;
    scheduledVisitsCount: number;
    status: BookingStatus;
    notes: string | null;
  };
  scheduledDates?: string[];
  daysOfWeek?: number[];
  durationDays?: number;
  frequency?: 'DAILY' | 'WEEKLY';
  maxSessions?: number;
}

export interface RecurringGenerationResult {
  parentBookingId: string;
  totalGenerated: number;
  skippedConflictsCount: number;
  skippedDuplicatesCount: number;
  skippedDates: string[];
  generatedSessionIds: string[];
}

export function resolveRecurringTargetDates(params: {
  startDate: string;
  bookingPlan: BookingPlan;
  scheduledDates?: string[];
  daysOfWeek?: number[];
  durationDays?: number;
  frequency?: 'DAILY' | 'WEEKLY';
  maxSessions?: number;
}): string[] {
  const maxSessions = Math.min(365, Math.max(1, params.maxSessions || 90));
  if (Array.isArray(params.scheduledDates) && params.scheduledDates.length > 0) {
    const clean = params.scheduledDates
      .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort();
    return Array.from(new Set(clean)).slice(0, maxSessions);
  }

  const totalDays =
    params.durationDays && params.durationDays > 0
      ? Math.min(365, params.durationDays)
      : params.bookingPlan === BookingPlan.MONTHLY
      ? 30
      : 7;

  const start = new Date(`${params.startDate}T00:00:00Z`);
  if (!Number.isFinite(start.getTime())) return [params.startDate];

  const dates: string[] = [];
  const cursor = new Date(start);
  const freq = params.frequency || (Array.isArray(params.daysOfWeek) && params.daysOfWeek.length > 0 ? 'WEEKLY' : 'DAILY');

  for (let d = 0; d < totalDays && dates.length < maxSessions; d++) {
    const dateStr = cursor.toISOString().slice(0, 10);
    const dow = cursor.getUTCDay();
    const matches =
      freq === 'WEEKLY' && Array.isArray(params.daysOfWeek) && params.daysOfWeek.length > 0
        ? params.daysOfWeek.includes(dow)
        : true;
    if (matches) dates.push(dateStr);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates.length > 0 ? dates : [params.startDate];
}

/**
 * Generates transactional, idempotent child visit rows for WEEKLY / MONTHLY hiring plans.
 */
export async function generateRecurringChildVisits(
  tx: Prisma.TransactionClient | PrismaClient,
  input: GenerateRecurringVisitsInput
): Promise<RecurringGenerationResult> {
  const p = input.parentBooking;
  const targetDates = resolveRecurringTargetDates({
    startDate: p.bookingDate,
    bookingPlan: p.bookingPlan,
    scheduledDates: input.scheduledDates,
    daysOfWeek: input.daysOfWeek,
    durationDays: input.durationDays,
    frequency: input.frequency,
    maxSessions: input.maxSessions,
  });

  const existingChildren = await tx.booking.findMany({
    where: { parentBookingId: p.id },
    select: { bookingDate: true },
  });
  const existingDateSet = new Set(existingChildren.map((c) => c.bookingDate));

  const rules = (p.pricingRules || {}) as Record<string, any>;
  const visitsDivisor = Math.max(1, targetDates.length || p.scheduledVisitsCount || 1);
  const perVisitPrice =
    rules.customerPricePerVisit !== undefined
      ? Number(rules.customerPricePerVisit)
      : toNum(p.perVisitPrice) || Number((toNum(p.totalAmount) / visitsDivisor).toFixed(2));
  const perVisitComm =
    rules.platformCommissionPerVisit !== undefined
      ? Number(rules.platformCommissionPerVisit)
      : Number((toNum(p.platformCommission) / visitsDivisor).toFixed(2));
  const perVisitProvider =
    rules.providerEarningPerVisit !== undefined
      ? Number(rules.providerEarningPerVisit)
      : Math.max(0, Number((perVisitPrice - perVisitComm).toFixed(2)));
  const perVisitDiscount =
    rules.discountAmountPerVisit !== undefined
      ? Number(rules.discountAmountPerVisit)
      : Number((toNum(p.discountFee) / visitsDivisor).toFixed(2));

  const childInitialStatus: BookingStatus =
    p.bookingSource === BookingSource.MANUAL
      ? BookingStatus.ACCEPTED
      : p.status === BookingStatus.ACCEPTED
      ? BookingStatus.ACCEPTED
      : p.providerId || p.clinicId || p.labId
      ? BookingStatus.PENDING
      : BookingStatus.SEARCHING;

  const skippedDates: string[] = [];
  const generatedSessionIds: string[] = [];
  let skippedConflictsCount = 0;
  let skippedDuplicatesCount = 0;
  let sessionIndex = existingChildren.length + 1;

  for (const dateStr of targetDates) {
    if (existingDateSet.has(dateStr)) {
      skippedDuplicatesCount++;
      skippedDates.push(dateStr);
      continue;
    }

    if (p.providerId || p.clinicId || p.labId) {
      const entityOr: any[] = [];
      if (p.providerId) entityOr.push({ providerId: p.providerId }, { assignedProviderId: p.providerId });
      if (p.clinicId) entityOr.push({ clinicId: p.clinicId });
      if (p.labId) entityOr.push({ labId: p.labId });

      const conflict = await tx.booking.findFirst({
        where: {
          parentBookingId: { not: p.id },
          bookingDate: dateStr,
          startTime: p.startTime,
          status: { in: [BookingStatus.PENDING, BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS] },
          OR: entityOr,
        },
        select: { id: true },
      });
      if (conflict) {
        skippedConflictsCount++;
        skippedDates.push(dateStr);
        continue;
      }
    }

    const otp = generateStartOtp();
    const childNumber = `${p.bookingNumber}-S${sessionIndex}`;
    const child = await tx.booking.create({
      data: {
        bookingNumber: childNumber,
        bookingSource: p.bookingSource,
        createdById: p.createdById,
        customerId: p.customerId,
        customerCarePulseId: p.customerCarePulseId,
        customerDetails: p.customerDetails as any,
        providerId: p.providerId,
        assignedProviderId: p.assignedProviderId,
        assignedProfessional: p.assignedProfessional ?? undefined,
        clinicId: p.clinicId,
        labId: p.labId,
        labOwnerUserId: p.labOwnerUserId,
        serviceCategoryId: p.serviceCategoryId,
        serviceId: p.serviceId,
        serviceMode: p.serviceMode,
        engagementType: p.engagementType,
        bookingPlan: p.bookingPlan,
        planType: p.planType,
        bookingFor: p.bookingFor,
        patientType: p.patientType,
        preferredProviderGender: p.preferredProviderGender,
        isRecurringParent: false,
        parentBookingId: p.id,
        scheduledVisitsCount: 1,
        serviceAddress: p.serviceAddress as any,
        bookingDate: dateStr,
        startTime: p.startTime,
        endTime: p.endTime,
        baseFee: perVisitPrice,
        homeCollectionFee: 0,
        visitCharges: 0,
        visitChargeType: 'FREE',
        discountFee: perVisitDiscount,
        totalAmount: perVisitPrice,
        perVisitPrice,
        discountPercent: toNum(p.discountPercent),
        platformFee: perVisitComm,
        platformCommission: perVisitComm,
        providerAmount: perVisitProvider,
        commissionType: p.commissionType || 'PERCENTAGE',
        commissionRate: toNum(p.commissionRate),
        pricingRules: p.pricingRules ?? undefined,
        policySnapshot: p.policySnapshot ?? undefined,
        serviceOtp: otp,
        serviceOtpHash: otp,
        status: childInitialStatus,
        notes: p.notes,
        statusHistory: {
          create: {
            status: childInitialStatus,
            changedBy: p.createdById,
            notes: `Auto-generated recurring visit #${sessionIndex} from hiring plan #${p.bookingNumber}`,
          },
        },
      },
    });

    existingDateSet.add(dateStr);
    generatedSessionIds.push(child.id);
    sessionIndex++;
  }

  return {
    parentBookingId: p.id,
    totalGenerated: generatedSessionIds.length,
    skippedConflictsCount,
    skippedDuplicatesCount,
    skippedDates,
    generatedSessionIds,
  };
}
