import Booking, { IBooking, PlanStatus } from '../models/Booking';
import { BookingStatus, BookingSource, BookingPlan } from '../constants/enums';

export interface GenerateSessionsInput {
  parentBooking: IBooking;
  durationWeeks?: number;
  maxSessionsToGenerate?: number;
  specificDates?: string[];
}

export const generateRecurringSessions = async ({
  parentBooking,
  durationWeeks = 2,
  maxSessionsToGenerate = 365,
  specificDates,
}: GenerateSessionsInput) => {
  if (!parentBooking.recurringConfig && (!specificDates || specificDates.length === 0)) {
    throw new Error('Parent booking missing recurring configuration');
  }

  const preferredTimeSlot =
    parentBooking.recurringConfig?.preferredTimeSlot || parentBooking.timeSlot;
  const generatedSessions: IBooking[] = [];
  const skippedDates: string[] = [];

  // Determine target dates
  let targetDates: string[] = [];

  if (specificDates && specificDates.length > 0) {
    targetDates = specificDates;
  } else if (parentBooking.recurringConfig) {
    const { frequency, startDate, daysOfWeek } = parentBooking.recurringConfig;
    const start = new Date(startDate);
    const totalDaysToScan = durationWeeks * 7;
    let current = new Date(start);

    for (let d = 0; d < totalDaysToScan && targetDates.length < maxSessionsToGenerate; d++) {
      const dateStr = current.toISOString().slice(0, 10);
      const dayOfWeek = current.getDay();

      let isTargetDay = false;
      if (frequency === 'DAILY') {
        isTargetDay = true;
      } else if (frequency === 'WEEKLY') {
        if (daysOfWeek && daysOfWeek.length > 0) {
          isTargetDay = daysOfWeek.includes(dayOfWeek);
        } else {
          isTargetDay = dayOfWeek === start.getDay();
        }
      }

      if (isTargetDay) {
        targetDates.push(dateStr);
      }

      current.setDate(current.getDate() + 1);
    }
  }

  // Determine per-visit pricing for child sessions
  const rules = parentBooking.pricingRules;
  const perVisitPrice = rules ? rules.customerPricePerVisit : (parentBooking.pricing?.perVisitPrice || parentBooking.pricing?.totalAmount || 0);
  const platformComm = rules ? rules.platformCommissionPerVisit : (parentBooking.pricing?.platformCommission || 0);
  const providerEarn = rules ? rules.providerEarningPerVisit : (parentBooking.pricing?.providerAmount || (perVisitPrice - platformComm));

  const childPricing = {
    baseFee: perVisitPrice,
    homeCollectionFee: 0,
    discountFee: rules?.discountAmountPerVisit || 0,
    totalAmount: perVisitPrice,
    perVisitPrice,
    scheduledVisitsCount: 1,
    discountPercent: rules?.discountPercent || 0,
    platformFee: platformComm,
    platformCommission: platformComm,
    providerAmount: providerEarn,
    commissionType: (parentBooking.pricing as any)?.commissionType || 'FIXED',
    commissionRate: (parentBooking.pricing as any)?.commissionRate || 0,
    commissionFixedAmount: platformComm,
  };

  let sessionIndex = 1;

  for (const dateStr of targetDates) {
    if (generatedSessions.length >= maxSessionsToGenerate) break;

    // 1. Conflict Check: Search for existing bookings on this date & timeSlot for this entity
    const conflictFilter: any = {
      bookingDate: dateStr,
      'timeSlot.startTime': preferredTimeSlot.startTime,
      status: { $in: [BookingStatus.PENDING, BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS] },
    };

    if (parentBooking.providerId) conflictFilter.providerId = parentBooking.providerId;
    if (parentBooking.clinicId) conflictFilter.clinicId = parentBooking.clinicId;
    if (parentBooking.labId) conflictFilter.labId = parentBooking.labId;

    const existingConflict = await Booking.findOne(conflictFilter);

    if (existingConflict) {
      skippedDates.push(dateStr);
    } else {
      // 2. Generate unique 4-digit start OTP for this individual session
      const sessionOtp = Math.floor(1000 + Math.random() * 9000).toString();

      // Child session status:
      // If manual: ACCEPTED. If online and parent accepted: ACCEPTED. Otherwise: PENDING / REQUESTED
      const initialStatus =
        parentBooking.bookingSource === BookingSource.MANUAL
          ? BookingStatus.ACCEPTED
          : parentBooking.status === BookingStatus.ACCEPTED
          ? BookingStatus.ACCEPTED
          : BookingStatus.PENDING;

      const sessionBooking = await Booking.create({
        bookingNumber: `${parentBooking.bookingNumber}-S${sessionIndex}`,
        bookingSource: parentBooking.bookingSource,
        createdById: parentBooking.createdById,
        customerId: parentBooking.customerId,
        customerCarePulseId: parentBooking.customerCarePulseId,
        customerDetails: parentBooking.customerDetails,
        providerId: parentBooking.providerId,
        providerCarePulseId: parentBooking.providerCarePulseId,
        clinicId: parentBooking.clinicId,
        labId: parentBooking.labId,
        serviceCategoryId: parentBooking.serviceCategoryId,
        serviceId: parentBooking.serviceId,
        serviceMode: parentBooking.serviceMode,
        engagementType: parentBooking.engagementType,
        bookingPlan: parentBooking.bookingPlan || (parentBooking as any).planType || BookingPlan.WEEKLY,
        planType: parentBooking.planType || parentBooking.bookingPlan || 'WEEKLY',
        pricingRules: parentBooking.pricingRules,
        bookingFor: parentBooking.bookingFor,
        patientType: parentBooking.patientType,
        preferredProviderGender: parentBooking.preferredProviderGender,
        isRecurringParent: false,
        parentBookingId: parentBooking._id,
        serviceAddress: parentBooking.serviceAddress,
        bookingDate: dateStr,
        timeSlot: preferredTimeSlot,
        pricing: childPricing,
        serviceOtp: sessionOtp,
        serviceOtpHash: sessionOtp,
        status: initialStatus,
        statusHistory: [
          {
            status: initialStatus,
            changedBy: parentBooking.createdById,
            timestamp: new Date(),
            notes: `Auto-generated recurring visit #${sessionIndex} from hiring plan #${parentBooking.bookingNumber}`,
          },
        ],
        notes: parentBooking.notes,
      });

      generatedSessions.push(sessionBooking);
      sessionIndex++;
    }
  }

  return {
    parentBookingId: parentBooking._id,
    totalGenerated: generatedSessions.length,
    skippedConflictsCount: skippedDates.length,
    skippedDates,
    generatedSessions,
  };
};
