import {
  AssignmentAction,
  BookingPlan,
  BookingSource,
  BookingStatus,
  CancelledByRole,
  EmployeeAcceptanceStatus,
  EngagementType,
  PlanStatus,
  PrismaClient,
  ProviderResponseStatus,
  ServiceMode,
} from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { bookingConfig } from '../config';
import { BookingAuthRequest } from '../middlewares/contextAuth';
import { generateRecurringChildVisits } from '../services/recurringEngine';
import {
  ALLOWED_TRANSITIONS,
  calculateDistanceMeters,
  callInternalJson,
  fetchCatalogQuote,
  fetchCatalogServicesByIds,
  fetchPolicySnapshotFromCompliance,
  formatDistanceLabel,
  generateBookingNumber,
  generateStartOtp,
  redeemCouponInternal,
  serializeBooking,
  todayISTDate,
  toNum,
  UUID_REGEX,
  validateBookingDateTimeIST,
} from '../utils/bookingUtils';

const ACTIVE_STATUSES: BookingStatus[] = [
  BookingStatus.REQUESTED,
  BookingStatus.SEARCHING,
  BookingStatus.PENDING,
  BookingStatus.ACCEPTED,
  BookingStatus.ASSIGNED,
  BookingStatus.ON_THE_WAY,
  BookingStatus.IN_PROGRESS,
  BookingStatus.SAMPLE_COLLECTED,
  BookingStatus.REPORTS_PENDING,
];

const UPCOMING_STATUSES: BookingStatus[] = [
  BookingStatus.REQUESTED,
  BookingStatus.SEARCHING,
  BookingStatus.PENDING,
  BookingStatus.ACCEPTED,
  BookingStatus.ASSIGNED,
  BookingStatus.ON_THE_WAY,
];

const COMPLETED_STATUSES: BookingStatus[] = [
  BookingStatus.COMPLETED,
  BookingStatus.PAYMENT_PENDING,
  BookingStatus.PAID,
];

export class BookingController {
  constructor(private readonly prisma: PrismaClient) {}

  private buildBookingAccessWhere(req: BookingAuthRequest): Record<string, any> | null {
    const role = req.user!.role.toUpperCase();
    const userId = req.user!.id;
    if (role === 'ADMIN') return {};
    if (role === 'CUSTOMER') return { customerId: userId };
    if (role === 'PROVIDER') {
      return { OR: [{ providerId: userId }, { assignedProviderId: userId }, { customerId: userId }] };
    }
    if (role === 'LAB') {
      return { OR: [{ labOwnerUserId: userId }, { labId: userId }, { customerId: userId }] };
    }
    if (role === 'CLINIC') {
      return { OR: [{ clinicId: userId }, { customerId: userId }] };
    }
    if (role === 'LAB_EMPLOYEE') {
      return { OR: [{ assignedEmployeeId: userId }, { assignedProviderId: userId }] };
    }
    return null;
  }

  private canViewBooking(booking: any, req: BookingAuthRequest): boolean {
    const role = req.user!.role.toUpperCase();
    const userId = req.user!.id;
    if (role === 'ADMIN') return true;
    if (booking.customerId === userId) return true;
    if (role === 'PROVIDER' && (booking.providerId === userId || booking.assignedProviderId === userId)) return true;
    if (role === 'LAB' && (booking.labOwnerUserId === userId || booking.labId === userId)) return true;
    if (role === 'CLINIC' && booking.clinicId === userId) return true;
    if (role === 'LAB_EMPLOYEE' && (booking.assignedEmployeeId === userId || booking.assignedProviderId === userId)) return true;
    return false;
  }

  private isAssignedWorkerOrOwner(booking: any, req: BookingAuthRequest): boolean {
    const role = req.user!.role.toUpperCase();
    const userId = req.user!.id;
    if (role === 'ADMIN') return true;
    if (role === 'PROVIDER') return booking.providerId === userId || booking.assignedProviderId === userId;
    if (role === 'LAB') return booking.labOwnerUserId === userId || booking.labId === userId;
    if (role === 'CLINIC') return booking.clinicId === userId;
    if (role === 'LAB_EMPLOYEE') return booking.assignedEmployeeId === userId || booking.assignedProviderId === userId;
    return false;
  }

  private async getDirectoryActorSummary(userId: string): Promise<any | null> {
    if (!UUID_REGEX.test(userId)) return null;
    const res = await callInternalJson<{ success: boolean; provider?: any; lab?: any; employee?: any }>(
      `${bookingConfig.directoryServiceUrl}/api/v1/directory/internal/actor-summary/${encodeURIComponent(userId)}`
    );
    if (res.ok && res.data?.success) return res.data;
    return null;
  }

  getPricingQuote = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const {
        serviceId,
        serviceCategoryId,
        categoryId,
        plan,
        engagementType,
        durationDays,
        labId,
        multiTestItems,
        couponDiscount,
        couponCode,
      } = req.body || {};

      const validCatUuid =
        serviceCategoryId && UUID_REGEX.test(String(serviceCategoryId))
          ? String(serviceCategoryId)
          : categoryId && UUID_REGEX.test(String(categoryId))
            ? String(categoryId)
            : undefined;
      const validSvcUuid = serviceId && UUID_REGEX.test(String(serviceId)) ? String(serviceId) : undefined;
      const resolvedCategory = validCatUuid || (Array.isArray(multiTestItems) ? multiTestItems[0]?.serviceId : undefined);
      if (!validSvcUuid && !resolvedCategory && (!Array.isArray(multiTestItems) || multiTestItems.length === 0)) {
        return res.status(400).json({ success: false, message: 'serviceId, categoryId, or multiTestItems is required' });
      }

      const resolvedPlan = String(
        plan ||
          (engagementType === 'DAILY' || engagementType === 'REGULAR_RECURRING'
            ? Number(durationDays) === 30
              ? 'MONTHLY'
              : Number(durationDays) === 7
                ? 'WEEKLY'
                : 'SINGLE'
            : 'SINGLE')
      );

      const quoteRes = await fetchCatalogQuote({
        serviceId: validSvcUuid || (serviceId && !resolvedCategory ? String(serviceId) : undefined),
        categoryId: resolvedCategory ? String(resolvedCategory) : undefined,
        labId: labId ? String(labId) : undefined,
        plan: resolvedPlan,
        multiTestItems: Array.isArray(multiTestItems) ? multiTestItems : undefined,
        couponDiscount: couponDiscount ? Number(couponDiscount) : undefined,
        couponCode: couponCode ? String(couponCode) : undefined,
      });

      if (!quoteRes.ok || !quoteRes.data?.calculation) {
        return res.status(quoteRes.status || 400).json({
          success: false,
          message: quoteRes.data?.message || 'Unable to compute authoritative quote',
        });
      }

      const calc = quoteRes.data.calculation;
      return res.json({
        success: true,
        calculation: calc,
        pricing: {
          baseFee: calc.customerPrice,
          visitCharges: calc.visitingCharges,
          homeCollectionFee: calc.visitingCharges,
          discountFee: calc.discountAmount,
          discountPercent: calc.discountPercent,
          totalAmount: calc.finalPayableAmount,
          perVisitPrice: calc.perVisitPrice,
          scheduledVisitsCount: calc.scheduledVisitsCount,
          platformFee: calc.platformCommission,
          platformCommission: calc.platformCommission,
          providerAmount: calc.providerEarnings,
          couponDiscount: calc.couponDiscount,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  private createBookingCore = async (
    req: BookingAuthRequest,
    res: Response,
    source: BookingSource
  ) => {
    const {
      customerId: bodyCustomerId,
      customerDetails,
      serviceCategoryId,
      serviceId,
      serviceMode,
      providerId,
      clinicId,
      labId,
      bookingDate,
      timeSlot,
      startTime,
      endTime,
      serviceAddress,
      notes,
      engagementType,
      plan,
      planType,
      bookingPlan,
      durationDays,
      dailySlots,
      multiTestItems,
      couponCode,
      couponDiscount,
    } = req.body || {};

    const resolvedCustomerId =
      source === BookingSource.MANUAL && bodyCustomerId && UUID_REGEX.test(String(bodyCustomerId))
        ? String(bodyCustomerId)
        : req.user!.id;

    const modeUpper = String(serviceMode || 'HOME_VISIT').toUpperCase();
    const effectiveAddress =
      serviceAddress ||
      (source === BookingSource.MANUAL && (modeUpper === 'CLINIC' || modeUpper === 'CLINIC_VISIT')
        ? { addressLine1: 'Walk-in Clinic Visit', city: 'Indore', state: 'MP', pincode: '452001' }
        : null);

    if (!bookingDate || (!timeSlot?.startTime && !startTime) || !effectiveAddress) {
      return res.status(400).json({
        success: false,
        message: 'bookingDate, timeSlot.startTime, and serviceAddress are required',
      });
    }

    if (source === BookingSource.ONLINE) {
      const slotCheck = validateBookingDateTimeIST(String(bookingDate), String(timeSlot?.startTime || startTime));
      if (!slotCheck.valid) {
        return res.status(400).json({ success: false, message: slotCheck.message });
      }
    }

    const validCategoryUuid =
      serviceCategoryId && UUID_REGEX.test(String(serviceCategoryId)) ? String(serviceCategoryId) : null;
    const validServiceUuid =
      serviceId && UUID_REGEX.test(String(serviceId)) ? String(serviceId) : null;
    const validMultiFirstUuid =
      Array.isArray(multiTestItems) &&
      multiTestItems[0] &&
      UUID_REGEX.test(String(multiTestItems[0]?.serviceId || multiTestItems[0]))
        ? String(multiTestItems[0]?.serviceId || multiTestItems[0])
        : null;

    const rawCategoryId = validCategoryUuid || validServiceUuid || validMultiFirstUuid;
    if (!rawCategoryId || !UUID_REGEX.test(String(rawCategoryId))) {
      return res.status(400).json({ success: false, message: 'Valid serviceCategoryId or serviceId UUID is required' });
    }
    const resolvedServiceId = validServiceUuid || String(rawCategoryId);

    const engRaw = String(engagementType || 'ONE_TIME').toUpperCase();
    const resolvedEngEnum: EngagementType =
      engRaw === 'DAILY' || engRaw === 'REGULAR_RECURRING' ? EngagementType.REGULAR_RECURRING : EngagementType.ONE_TIME;

    const rawPlan = String(plan || planType || bookingPlan || 'SINGLE').toUpperCase();
    let resolvedPlanEnum: BookingPlan = BookingPlan.SINGLE;
    if (rawPlan === 'WEEKLY' || rawPlan === 'DAILY_7' || Number(durationDays) === 7) {
      resolvedPlanEnum = BookingPlan.WEEKLY;
    } else if (rawPlan === 'MONTHLY' || rawPlan === 'DAILY_30' || Number(durationDays) === 30) {
      resolvedPlanEnum = BookingPlan.MONTHLY;
    }

    let validMultiItems: Array<{ serviceId: string }> | undefined;
    let catalogItemsDetail: any[] = [];
    if (Array.isArray(multiTestItems) && multiTestItems.length > 0) {
      const ids = multiTestItems.map((m: any) => String(m.serviceId || m)).filter((id: string) => UUID_REGEX.test(id));
      if (ids.length === 0) {
        return res.status(400).json({ success: false, message: 'multiTestItems must include valid service UUIDs' });
      }
      validMultiItems = ids.map((id: string) => ({ serviceId: id }));
      const svcRes = await fetchCatalogServicesByIds(ids);
      catalogItemsDetail = svcRes.data?.services || [];
    }

    const quoteRes = await fetchCatalogQuote({
      serviceId: serviceId && UUID_REGEX.test(String(serviceId)) ? String(serviceId) : undefined,
      categoryId: String(rawCategoryId),
      labId: labId && UUID_REGEX.test(String(labId)) ? String(labId) : undefined,
      plan: rawPlan || resolvedPlanEnum,
      multiTestItems: validMultiItems,
      couponCode: couponCode ? String(couponCode) : undefined,
      couponDiscount: couponDiscount ? Number(couponDiscount) : undefined,
    });

    if (!quoteRes.ok || !quoteRes.data?.calculation) {
      return res.status(quoteRes.status || 400).json({
        success: false,
        message: quoteRes.data?.message || 'Unable to compute authoritative booking pricing from Catalog Service',
      });
    }

    const calc = quoteRes.data.calculation;
    const resolvedCategoryUuid =
      validCategoryUuid ||
      (calc?.categoryId && UUID_REGEX.test(String(calc.categoryId)) ? String(calc.categoryId) : String(rawCategoryId));
    const policySnapshot = await fetchPolicySnapshotFromCompliance();
    const bookingNumber = generateBookingNumber();
    const serviceOtp = generateStartOtp();

    let labOwnerUserId: string | null = null;
    if (labId && UUID_REGEX.test(String(labId))) {
      const labRes = await callInternalJson<{ success: boolean; lab?: any }>(
        `${bookingConfig.directoryServiceUrl}/api/v1/labs/${encodeURIComponent(String(labId))}`
      );
      labOwnerUserId = labRes.data?.lab?.userId || null;
    }

    let resolvedStatus: BookingStatus = BookingStatus.REQUESTED;
    if (source === BookingSource.MANUAL && (providerId || labId || clinicId)) {
      resolvedStatus = BookingStatus.ACCEPTED;
    } else if (!providerId && !labId && !clinicId) {
      resolvedStatus = BookingStatus.SEARCHING;
    }

    let assignedProfessional: Record<string, any> | undefined;
    if (providerId && UUID_REGEX.test(String(providerId)) && resolvedStatus === BookingStatus.ACCEPTED) {
      const actor = await this.getDirectoryActorSummary(String(providerId));
      if (actor?.provider) {
        assignedProfessional = {
          name: actor.provider.name || 'Healthcare Professional',
          photoUrl: actor.provider.avatarUrl || actor.provider.profilePhoto || null,
          role: 'PROVIDER',
          category: actor.provider.category || actor.provider.specialty || 'Healthcare Provider',
          qualification: actor.provider.qualification || null,
          experienceYears: actor.provider.experienceYears || null,
          rating: toNum(actor.provider.rating),
        };
      }
    }

    const itemById = new Map<string, any>(catalogItemsDetail.map((s) => [s.id, s]));
    const bookingItemsCreate = (validMultiItems || []).map((it) => {
      const svc = itemById.get(it.serviceId);
      const price = svc
        ? toNum(svc.discountedPrice ?? svc.customerPrice ?? svc.basePrice)
        : calc.customerPrice / Math.max(1, validMultiItems!.length);
      return {
        serviceId: it.serviceId,
        name: svc?.name || 'Service Item',
        serviceName: svc?.name || 'Service Item',
        price,
        originalPrice: svc ? toNum(svc.basePrice ?? price) : price,
        discountPercent: toNum(svc?.discountPercent),
        testCategory: svc?.testCategory || null,
      };
    });

    const modeRaw = String(serviceMode || 'HOME_VISIT').toUpperCase();
    const resolvedMode: ServiceMode =
      modeRaw === 'CLINIC' || modeRaw === 'CLINIC_VISIT'
        ? ServiceMode.CLINIC_VISIT
        : modeRaw === 'LAB' || modeRaw === 'LAB_VISIT'
          ? ServiceMode.LAB_VISIT
          : ServiceMode.HOME_VISIT;

    // Hydrate real customer name, phone & email from directory-service when missing or generic 'Patient'
    let resolvedCustomerDetails: Record<string, any> =
      customerDetails && typeof customerDetails === 'object' ? { ...customerDetails } : {};
    const rawCustName = String(resolvedCustomerDetails.name || req.body?.customerName || '').trim();
    const rawCustPhone = String(resolvedCustomerDetails.phone || req.body?.customerPhone || '').trim();
    if (!rawCustName || rawCustName.toLowerCase() === 'patient' || !rawCustPhone) {
      const custRes = await callInternalJson<any>(
        `${bookingConfig.directoryServiceUrl}/api/v1/directory/internal/customer/${resolvedCustomerId}/summary`,
        { method: 'GET' }
      ).catch(() => ({ ok: false, data: null }));
      const fetched = custRes?.ok ? custRes.data?.customer : null;
      resolvedCustomerDetails = {
        ...resolvedCustomerDetails,
        name:
          rawCustName && rawCustName.toLowerCase() !== 'patient'
            ? rawCustName
            : fetched?.fullName || rawCustName || 'Patient',
        phone: rawCustPhone || fetched?.phone || '',
        email: resolvedCustomerDetails.email || fetched?.email || req.user?.email || '',
      };
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const isRecurringPlan =
        resolvedPlanEnum === BookingPlan.WEEKLY || resolvedPlanEnum === BookingPlan.MONTHLY;

      const booking = await tx.booking.create({
        data: {
          bookingNumber,
          bookingSource: source,
          createdById: req.user!.id,
          customerId: resolvedCustomerId,
          customerCarePulseId: req.user?.carePulseId || null,
          customerDetails: resolvedCustomerDetails,
          providerId: providerId && UUID_REGEX.test(String(providerId)) ? String(providerId) : null,
          assignedProviderId: providerId && UUID_REGEX.test(String(providerId)) ? String(providerId) : null,
          assignedProfessional: assignedProfessional ? (assignedProfessional as any) : undefined,
          clinicId: clinicId && UUID_REGEX.test(String(clinicId)) ? String(clinicId) : null,
          labId: labId && UUID_REGEX.test(String(labId)) ? String(labId) : null,
          labOwnerUserId,
          serviceCategoryId: resolvedCategoryUuid,
          serviceId: resolvedServiceId,
          serviceMode: resolvedMode,
          engagementType: resolvedEngEnum,
          bookingPlan: resolvedPlanEnum,
          planType: resolvedPlanEnum,
          isRecurringParent: isRecurringPlan,
          planStatus: isRecurringPlan ? PlanStatus.ACTIVE : undefined,
          scheduledVisitsCount: calc.scheduledVisitsCount || 1,
          recurringConfig:
            isRecurringPlan || durationDays || dailySlots || Array.isArray(req.body?.scheduledDates)
              ? ({
                  frequency: req.body?.frequency || (Array.isArray(req.body?.daysOfWeek) ? 'WEEKLY' : 'DAILY'),
                  daysOfWeek: Array.isArray(req.body?.daysOfWeek) ? req.body.daysOfWeek : undefined,
                  scheduledDates: Array.isArray(req.body?.scheduledDates) ? req.body.scheduledDates : undefined,
                  durationDays: durationDays ? Number(durationDays) : calc.scheduledVisitsCount || (resolvedPlanEnum === BookingPlan.MONTHLY ? 30 : 7),
                  dailySlots: dailySlots || null,
                } as any)
              : undefined,
          serviceAddress: effectiveAddress,
          bookingDate: String(bookingDate),
          startTime: String(timeSlot?.startTime || startTime),
          endTime: String(timeSlot?.endTime || endTime || '10:00'),
          baseFee: calc.customerPrice,
          homeCollectionFee: calc.visitingCharges,
          visitCharges: calc.visitingCharges,
          visitChargeType: calc.visitingCharges === 0 ? 'FREE' : 'PAID',
          discountFee: calc.discountAmount,
          totalAmount: calc.finalPayableAmount,
          perVisitPrice: calc.perVisitPrice,
          discountPercent: calc.discountPercent,
          platformFee: calc.platformCommission,
          platformCommission: calc.platformCommission,
          providerAmount: calc.providerEarnings,
          commissionType: calc.commissionType || 'PERCENTAGE',
          commissionRate: calc.commissionRate || 0,
          couponCode: calc.couponCode || (couponCode ? String(couponCode).toUpperCase() : null),
          couponDiscount: calc.couponDiscount || 0,
          pricingRules: calc,
          policySnapshot: policySnapshot as any,
          serviceOtp,
          serviceOtpHash: serviceOtp,
          status: resolvedStatus,
          sampleCollectionStatus: labId ? 'PENDING' : null,
          notes: notes ? String(notes) : null,
          items: bookingItemsCreate.length > 0 ? { create: bookingItemsCreate } : undefined,
          statusHistory: {
            create: {
              status: resolvedStatus,
              changedBy: req.user!.id,
              notes: source === BookingSource.MANUAL ? 'Manual booking created by Admin' : 'Booking created online',
            },
          },
        },
        include: { items: true, statusHistory: true },
      });

      let recurringSummary: any = null;
      if (isRecurringPlan) {
        recurringSummary = await generateRecurringChildVisits(tx, {
          parentBooking: booking as any,
          scheduledDates: Array.isArray(req.body?.scheduledDates) ? req.body.scheduledDates : undefined,
          daysOfWeek: Array.isArray(req.body?.daysOfWeek) ? req.body.daysOfWeek : undefined,
          durationDays: durationDays ? Number(durationDays) : undefined,
          frequency: req.body?.frequency,
        });
      }

      await writeOutboxEvent(tx, {
        eventType: 'booking.created',
        aggregateId: booking.id,
        payload: {
          bookingId: booking.id,
          bookingNumber: booking.bookingNumber,
          customerId: booking.customerId,
          providerId: booking.providerId,
          labId: booking.labId,
          labOwnerUserId: booking.labOwnerUserId,
          totalAmount: toNum(booking.totalAmount),
          bookingDate: booking.bookingDate,
          startTime: booking.startTime,
          status: booking.status,
          recurringSessionsGenerated: recurringSummary?.totalGenerated || 0,
        },
      });

      return { booking, recurringSummary };
    });

    if (created.booking.couponCode) {
      await redeemCouponInternal({
        couponCode: created.booking.couponCode,
        customerId: resolvedCustomerId,
        bookingId: created.booking.id,
      }).catch(() => {});
    }

    return res.status(201).json({
      success: true,
      message: created.recurringSummary
        ? `Recurring plan created with ${created.recurringSummary.totalGenerated} scheduled visit(s)`
        : 'Booking created successfully',
      booking: serializeBooking(created.booking),
      ...(created.recurringSummary ? { recurringPlan: created.recurringSummary } : {}),
    });
  };

  createOnlineBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      return await this.createBookingCore(req, res, BookingSource.ONLINE);
    } catch (err) {
      return next(err);
    }
  };

  createManualBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const role = req.user!.role.toUpperCase();
      if (role === 'CLINIC') {
        const requestedClinicId = req.body?.clinicId ? String(req.body.clinicId).trim() : '';
        if (requestedClinicId && requestedClinicId !== req.user!.id) {
          return res.status(403).json({
            success: false,
            message: 'Clinics can only create manual bookings under their own clinic account.',
          });
        }
        if (req.body?.labId) {
          return res.status(403).json({
            success: false,
            message: 'Clinics cannot assign external laboratory bookings via manual clinic desk.',
          });
        }
        req.body = {
          ...(req.body || {}),
          clinicId: req.user!.id,
          serviceMode: req.body?.serviceMode || 'CLINIC_VISIT',
        };
      }
      return await this.createBookingCore(req, res, BookingSource.MANUAL);
    } catch (err) {
      return next(err);
    }
  };

  getProviderPendingCount = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const role = req.user!.role.toUpperCase();
      const userId = req.user!.id;
      const pendingStatuses: BookingStatus[] = [BookingStatus.SEARCHING, BookingStatus.REQUESTED, BookingStatus.PENDING];

      const where =
        role === 'CLINIC'
          ? { clinicId: userId, status: { in: pendingStatuses } }
          : role === 'ADMIN'
            ? { status: { in: pendingStatuses } }
            : {
                status: { in: pendingStatuses },
                OR: [
                  { providerId: userId },
                  { assignedProviderId: userId },
                  { AND: [{ providerId: null }, { labId: null }, { clinicId: null }] },
                ],
              };

      const count = await this.prisma.booking.count({ where });
      return res.json({ success: true, count });
    } catch (err) {
      return next(err);
    }
  };

  getMyBookings = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const baseWhere = this.buildBookingAccessWhere(req);
      if (!baseWhere) {
        return res.status(403).json({ success: false, message: 'Role not permitted to list bookings.' });
      }
      const { status, bookingDate, limit } = req.query;
      const where: any = { ...baseWhere };
      if (status && typeof status === 'string') {
        const statuses = status.split(',').map((s) => s.trim().toUpperCase()) as BookingStatus[];
        where.status = statuses.length === 1 ? statuses[0] : { in: statuses };
      }
      if (bookingDate && typeof bookingDate === 'string') {
        where.bookingDate = bookingDate;
      }

      const take = Math.min(200, Math.max(1, Number(limit || 50)));
      const bookings = await this.prisma.booking.findMany({
        where,
        include: { items: true },
        orderBy: { createdAt: 'desc' },
        take,
      });

      const isCustomer = req.user!.role.toUpperCase() === 'CUSTOMER';
      const isEmployee = req.user!.role.toUpperCase() === 'LAB_EMPLOYEE';
      const serialized = bookings.map((b) =>
        serializeBooking(b, {
          hideOtp: !isCustomer && req.user!.role.toUpperCase() !== 'ADMIN',
          hideFinancials: isEmployee,
        })
      );

      return res.json({ success: true, count: serialized.length, bookings: serialized });
    } catch (err) {
      return next(err);
    }
  };

  getCustomerActiveBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const booking = await this.prisma.booking.findFirst({
        where: {
          customerId: req.user!.id,
          status: { in: ACTIVE_STATUSES },
        },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
      });
      return res.json({ success: true, booking: booking ? serializeBooking(booking) : null });
    } catch (err) {
      return next(err);
    }
  };

  getPreviouslyBookedProviders = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const bookings = await this.prisma.booking.findMany({
        where: {
          customerId: req.user!.id,
          status: { in: COMPLETED_STATUSES },
          OR: [{ providerId: { not: null } }, { assignedProviderId: { not: null } }],
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      const seen = new Set<string>();
      const providers: any[] = [];
      for (const b of bookings) {
        const pid = b.assignedProviderId || b.providerId;
        if (!pid || seen.has(pid)) continue;
        seen.add(pid);
        providers.push({
          providerId: pid,
          assignedProfessional: b.assignedProfessional,
          lastBookingDate: b.bookingDate,
          serviceCategoryId: b.serviceCategoryId,
        });
      }
      return res.json({ success: true, providers });
    } catch (err) {
      return next(err);
    }
  };

  getProviderBookings = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const bookings = await this.prisma.booking.findMany({
        where: {
          OR: [
            { providerId: userId },
            { assignedProviderId: userId },
            { status: { in: [BookingStatus.SEARCHING, BookingStatus.PENDING] }, providerId: null, labId: null, clinicId: null },
          ],
        },
        include: { items: true, providerResponses: { where: { providerId: userId } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      const filtered = bookings.filter((b) => {
        if (b.providerId === userId || b.assignedProviderId === userId) return true;
        return !b.providerResponses.some((r) => r.status === ProviderResponseStatus.REJECTED);
      });

      return res.json({
        success: true,
        bookings: filtered.map((b) => serializeBooking(b, { hideOtp: true })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getProviderAnalytics = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const todayStr = todayISTDate();

      const allBookings = await this.prisma.booking.findMany({
        where: { OR: [{ providerId: userId }, { assignedProviderId: userId }] },
        orderBy: { createdAt: 'desc' },
        take: 500,
      });

      const toISTDateOrNull = (val: Date | string | null | undefined): string | null => {
        if (!val) return null;
        const d = val instanceof Date ? val : new Date(val);
        return Number.isNaN(d.getTime()) ? null : todayISTDate(d);
      };
      const getCommission = (b: any) => toNum(b.platformCommission) || toNum(b.platformFee);
      const getProviderNet = (b: any) => {
        const net = toNum(b.providerAmount);
        if (net > 0) return net;
        return Math.max(0, toNum(b.totalAmount) - getCommission(b));
      };

      const completed = allBookings.filter((b) => COMPLETED_STATUSES.includes(b.status));
      const todayList = allBookings.filter((b) => {
        if (b.status === BookingStatus.CANCELLED || b.status === BookingStatus.REJECTED) return false;
        return (
          b.bookingDate === todayStr ||
          toISTDateOrNull(b.createdAt) === todayStr ||
          toISTDateOrNull(b.serviceCompletedAt) === todayStr ||
          toISTDateOrNull(b.paidAt) === todayStr
        );
      });
      const todayCompleted = completed.filter((b) => {
        const compDate = toISTDateOrNull(b.serviceCompletedAt);
        const paidDate = toISTDateOrNull(b.paidAt);
        if (compDate === todayStr || paidDate === todayStr) return true;
        return !compDate && !paidDate && b.bookingDate === todayStr;
      });
      const pendingRequests = allBookings.filter(
        (b) => b.status === BookingStatus.REQUESTED || b.status === BookingStatus.SEARCHING || b.status === BookingStatus.PENDING
      );
      const activeBookings = allBookings.filter(
        (b) =>
          b.status === BookingStatus.ACCEPTED ||
          b.status === BookingStatus.ASSIGNED ||
          b.status === BookingStatus.ON_THE_WAY ||
          b.status === BookingStatus.IN_PROGRESS
      );
      const upcoming = allBookings.filter((b) => UPCOMING_STATUSES.includes(b.status));

      const totalEarnings = completed.reduce((acc, b) => acc + getProviderNet(b), 0);
      const totalGrossEarnings = completed.reduce((acc, b) => acc + toNum(b.totalAmount), 0);
      const totalPlatformChargesDeducted = completed.reduce((acc, b) => acc + getCommission(b), 0);

      const todayEarnings = todayCompleted.reduce((acc, b) => acc + getProviderNet(b), 0);
      const todayGrossEarnings = todayCompleted.reduce((acc, b) => acc + toNum(b.totalAmount), 0);
      const todayPlatformCharges = todayCompleted.reduce((acc, b) => acc + getCommission(b), 0);

      const filteredBookingsList = todayList.map((b) => ({
        _id: b.id,
        bookingId: b.id,
        bookingNumber: b.bookingNumber,
        status: b.status,
        paymentStatus: b.paymentStatus,
        bookingDate: b.bookingDate,
        totalAmount: toNum(b.totalAmount),
        providerAmount: getProviderNet(b),
        platformFee: getCommission(b),
        isCancelled: false,
      }));

      const settleRes = await callInternalJson<any>(
        `${bookingConfig.paymentServiceUrl}/api/v1/settlements/internal/restriction/${encodeURIComponent(userId)}`
      );
      const st = settleRes.data || {};

      return res.json({
        success: true,
        summary: {
          totalEarnings,
          netEarnings: totalEarnings,
          totalGrossEarnings,
          totalEarningsTillDate: totalGrossEarnings,
          totalPlatformChargesDeducted,
          todayEarnings,
          todayNetEarnings: todayEarnings,
          todayGrossEarnings,
          todayPlatformCharges,
          totalBookings: allBookings.length,
          totalBookingsTillDate: allBookings.length,
          totalCompletedBookings: completed.length,
          todayBookings: todayList.length,
          todayCompletedBookings: todayCompleted.length,
          pendingBookingsCount: pendingRequests.length,
          activeBookingsCount: activeBookings.length,
          todayDateIST: todayStr,
          completedBookingsCount: completed.length,
          cancelledBookingsCount: allBookings.filter((b) => b.status === BookingStatus.CANCELLED).length,
          totalUpcomingVisits: upcoming.length,
          totalPlatformAmountDue: toNum(st.totalPlatformDue),
          platformAmountDue: toNum(st.totalPlatformDue),
          overdueAmount: toNum(st.overdueAmount),
          overdueCount: Number(st.overdueCount || 0),
          earliestDeadline: st.earliestDeadline || null,
          remainingSeconds: st.remainingSeconds ?? null,
          isRestricted: Boolean(st.isRestricted),
          paymentStatus: st.paymentStatus || 'CLEAR',
          restrictionReason: st.restrictionReason || null,
        },
        todayEarnings,
        completedCount: completed.length,
        upcomingCount: upcoming.length,
        platformAmountDue: toNum(st.totalPlatformDue),
        totalPlatformAmountDue: toNum(st.totalPlatformDue),
        overdueAmount: toNum(st.overdueAmount),
        isRestricted: Boolean(st.isRestricted),
        totalEarnings,
        filteredAnalytics: {
          range: String(req.query.range || 'today'),
          totalPlatformFee: todayPlatformCharges,
          totalGrossEarnings: todayGrossEarnings,
          totalNetEarnings: todayEarnings,
          bookingsList: filteredBookingsList,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getClinicBookings = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const bookings = await this.prisma.booking.findMany({
        where: { clinicId: req.user!.id },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return res.json({ success: true, bookings: bookings.map((b) => serializeBooking(b, { hideOtp: true })) });
    } catch (err) {
      return next(err);
    }
  };

  getLabBookings = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const bookings = await this.prisma.booking.findMany({
        where: { OR: [{ labOwnerUserId: userId }, { labId: userId }] },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return res.json({ success: true, bookings: bookings.map((b) => serializeBooking(b, { hideOtp: true })) });
    } catch (err) {
      return next(err);
    }
  };

  getOwnerBookings = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const isAdmin = req.user!.role.toUpperCase() === 'ADMIN';
      const searchQ = String(req.query.q || '').trim().toLowerCase();

      let actorLabId: string | null = null;
      if (!isAdmin) {
        const actor = await this.getDirectoryActorSummary(userId).catch(() => null);
        if (actor?.lab?.id && UUID_REGEX.test(String(actor.lab.id))) {
          actorLabId = String(actor.lab.id);
        }
      }

      const ownerOrConditions: Array<Record<string, any>> = [{ labOwnerUserId: userId }, { labId: userId }];
      if (actorLabId) ownerOrConditions.push({ labId: actorLabId });

      const bookings = await this.prisma.booking.findMany({
        where: isAdmin ? { labId: { not: null } } : { OR: ownerOrConditions },
        include: { items: true, assignmentHistory: true },
        orderBy: { createdAt: 'desc' },
        take: searchQ ? 200 : 100,
      });

      let serialized = bookings.map((b) => serializeBooking(b, { hideOtp: true }));
      if (searchQ) {
        serialized = serialized.filter((b: any) => {
          const details = (b.customerDetails || {}) as Record<string, any>;
          const haystacks = [
            b.customerCarePulseId,
            b.customerId,
            b.bookingNumber,
            b.id,
            details.name,
            details.phone,
            details.mobile,
            ...(Array.isArray(b.items) ? b.items.map((it: any) => it.serviceName || it.name) : []),
          ];
          return haystacks.some((val) => val && String(val).toLowerCase().includes(searchQ));
        });
      }

      return res.json({ success: true, bookings: serialized });
    } catch (err) {
      return next(err);
    }
  };

  getBookingById = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      }
      const booking = await this.prisma.booking.findUnique({
        where: { id },
        include: { items: true, statusHistory: { orderBy: { timestamp: 'asc' } }, assignmentHistory: true },
      });
      if (!booking) {
        return res.status(404).json({ success: false, message: 'Booking not found' });
      }
      if (!this.canViewBooking(booking, req)) {
        return res.status(403).json({ success: false, message: 'Access denied to this booking' });
      }
      const role = req.user!.role.toUpperCase();
      const serialized: any = serializeBooking(booking, {
        hideOtp: booking.customerId !== req.user!.id && role !== 'ADMIN',
        hideFinancials: role === 'LAB_EMPLOYEE',
      });

      const targetProviderUserId = booking.assignedProviderId || booking.providerId;
      if (targetProviderUserId) {
        const existingProf: Record<string, any> = (serialized.assignedProfessional as any) || {};
        const needsHydration =
          !existingProf.fullName ||
          !existingProf.professionalId ||
          !existingProf.qualification ||
          existingProf.experienceYears == null;
        if (needsHydration) {
          const summary = await this.getDirectoryActorSummary(targetProviderUserId);
          if (summary?.provider) {
            const p = summary.provider;
            serialized.assignedProfessional = {
              ...existingProf,
              source: existingProf.source || 'INDIVIDUAL_PROVIDER',
              professionalId: existingProf.professionalId || p.id || p.userId || targetProviderUserId,
              userId: p.userId || targetProviderUserId,
              carePulseId: existingProf.carePulseId || p.carePulseId || null,
              fullName: existingProf.fullName || existingProf.name || p.name || 'Healthcare Specialist',
              name: existingProf.name || existingProf.fullName || p.name || 'Healthcare Specialist',
              photo: existingProf.photo || existingProf.photoUrl || p.avatarUrl || p.profilePhoto || null,
              photoUrl: existingProf.photoUrl || existingProf.photo || p.avatarUrl || p.profilePhoto || null,
              category: existingProf.category || p.category || p.specialty || 'Healthcare Provider',
              qualification: existingProf.qualification || p.qualification || 'Verified Healthcare Specialist',
              experienceYears: existingProf.experienceYears ?? p.experienceYears ?? 0,
              rating: existingProf.rating ?? toNum(p.rating),
              reviewCount: existingProf.reviewCount ?? toNum(p.reviewCount),
              phone:
                ['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'].includes(String(booking.status)) || role === 'ADMIN'
                  ? existingProf.phone || p.phone || ''
                  : undefined,
              isVerified: Boolean(existingProf.isVerified ?? existingProf.verified ?? p.isVerified ?? true),
            };
          } else if (existingProf.name && !existingProf.fullName) {
            serialized.assignedProfessional = {
              ...existingProf,
              fullName: existingProf.name,
              photo: existingProf.photo || existingProf.photoUrl || null,
              professionalId: existingProf.professionalId || targetProviderUserId,
            };
          }
        }
      }

      if (!serialized.serviceName && Array.isArray(serialized.items) && serialized.items.length > 0) {
        serialized.serviceName = serialized.items[0].serviceName || serialized.items[0].name || null;
      }

      return res.json({
        success: true,
        booking: serialized,
      });
    } catch (err) {
      return next(err);
    }
  };

  getLiveBookingStatus = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      if (!this.canViewBooking(booking, req)) return res.status(403).json({ success: false, message: 'Access denied' });

      const showOtp = booking.customerId === req.user!.id || req.user!.role.toUpperCase() === 'ADMIN';
      return res.json({
        success: true,
        liveStatus: {
          bookingId: booking.id,
          bookingNumber: booking.bookingNumber,
          status: booking.status,
          paymentStatus: booking.paymentStatus,
          sampleCollectionStatus: booking.sampleCollectionStatus,
          providerArrivedAt: booking.providerArrivedAt,
          serviceStartedAt: booking.serviceStartedAt,
          serviceCompletedAt: booking.serviceCompletedAt,
          assignedProfessional: booking.assignedProfessional,
          serviceOtp: showOtp ? booking.serviceOtp : undefined,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getBookingContact = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

      const role = req.user!.role.toUpperCase();
      const userId = req.user!.id;
      const isParticipant =
        role === 'ADMIN' ||
        booking.customerId === userId ||
        booking.providerId === userId ||
        booking.assignedProviderId === userId ||
        booking.labOwnerUserId === userId ||
        booking.assignedEmployeeId === userId;

      if (!isParticipant) {
        return res.status(403).json({ success: false, message: 'Not authorized to view contact for this booking' });
      }

      if (
        role !== 'ADMIN' &&
        booking.status !== BookingStatus.ACCEPTED &&
        booking.status !== BookingStatus.IN_PROGRESS &&
        booking.status !== BookingStatus.ON_THE_WAY
      ) {
        return res.status(403).json({
          success: false,
          message: 'Contact details are only visible while a booking is ACCEPTED, ON_THE_WAY, or IN_PROGRESS.',
        });
      }

      const customerInfo = (booking.customerDetails as Record<string, any>) || {};
      const assigned = (booking.assignedProfessional as Record<string, any>) || {};
      return res.json({
        success: true,
        contact: {
          customer: {
            id: booking.customerId,
            carePulseId: booking.customerCarePulseId,
            name: customerInfo.name || 'Patient',
            phone: customerInfo.phone || '',
          },
          provider: {
            id: assigned.professionalId || booking.assignedEmployeeId || booking.assignedProviderId || booking.providerId,
            userId: booking.assignedEmployeeId || booking.assignedProviderId || booking.providerId,
            carePulseId: assigned.carePulseId || null,
            name: assigned.fullName || assigned.name || 'Assigned Professional',
            phone: assigned.phone || '',
            photoUrl: assigned.photo || assigned.photoUrl || null,
            qualification: assigned.qualification || null,
            experienceYears: assigned.experienceYears ?? null,
            rating: assigned.rating != null ? toNum(assigned.rating) : null,
            reviewCount: assigned.reviewCount != null ? toNum(assigned.reviewCount) : null,
          },
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  acceptBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const role = req.user!.role.toUpperCase();
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });

      if (role === 'PROVIDER') {
        const settleRes = await callInternalJson<{ isRestricted?: boolean; restrictionReason?: string; overdueAmount?: number }>(
          `${bookingConfig.paymentServiceUrl}/api/v1/settlements/internal/restriction/${encodeURIComponent(userId)}`
        );
        if (settleRes.ok && settleRes.data?.isRestricted) {
          return res.status(403).json({
            success: false,
            code: 'CASH_SETTLEMENT_OVERDUE',
            message:
              settleRes.data.restrictionReason ||
              'Cash settlement payment overdue (>24 hours). Please clear dues before accepting new bookings.',
            overdueAmount: settleRes.data.overdueAmount,
          });
        }
      }

      const existing = await this.prisma.booking.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ success: false, message: 'Booking not found' });

      if (role === 'LAB' && existing.labOwnerUserId && existing.labOwnerUserId !== userId && existing.labId !== userId) {
        return res.status(403).json({ success: false, message: 'This booking belongs to a different diagnostic centre.' });
      }
      if (role === 'PROVIDER' && existing.providerId && existing.providerId !== userId) {
        return res.status(403).json({ success: false, message: 'Booking is targeted to another provider.' });
      }

      let assignedProfessional: Record<string, any> | undefined = (existing.assignedProfessional as any) || undefined;
      const actorSummary = await this.getDirectoryActorSummary(userId);
      if (role === 'PROVIDER') {
        if (actorSummary?.provider && !actorSummary.provider.isVerified && process.env.REQUIRE_VERIFIED_PROVIDER === 'true') {
          return res.status(403).json({ success: false, message: 'Only verified providers can accept bookings.' });
        }
        assignedProfessional = {
          source: 'INDIVIDUAL_PROVIDER',
          professionalId: actorSummary?.provider?.id || userId,
          userId,
          carePulseId: actorSummary?.provider?.carePulseId || null,
          fullName: actorSummary?.provider?.name || req.body?.providerName || 'Healthcare Provider',
          name: actorSummary?.provider?.name || req.body?.providerName || 'Healthcare Provider',
          photo: actorSummary?.provider?.avatarUrl || actorSummary?.provider?.profilePhoto || null,
          photoUrl: actorSummary?.provider?.avatarUrl || actorSummary?.provider?.profilePhoto || null,
          phone: actorSummary?.provider?.phone || '',
          role: 'PROVIDER',
          category: actorSummary?.provider?.category || actorSummary?.provider?.specialty || 'Healthcare Provider',
          qualification: actorSummary?.provider?.qualification || null,
          experienceYears: actorSummary?.provider?.experienceYears || 0,
          rating: toNum(actorSummary?.provider?.rating),
          reviewCount: toNum(actorSummary?.provider?.reviewCount),
          isVerified: Boolean(actorSummary?.provider?.isVerified ?? true),
          verified: Boolean(actorSummary?.provider?.isVerified ?? true),
        };
      }

      const startOtp = existing.serviceOtp || generateStartOtp();
      const updated = await this.prisma.$transaction(async (tx) => {
        const cas = await tx.booking.updateMany({
          where: {
            id,
            status: { in: [BookingStatus.REQUESTED, BookingStatus.SEARCHING, BookingStatus.PENDING] },
          },
          data: {
            status: BookingStatus.ACCEPTED,
            providerId: role === 'PROVIDER' ? userId : existing.providerId,
            assignedProviderId: role === 'PROVIDER' ? userId : existing.assignedProviderId,
            labOwnerUserId: role === 'LAB' ? userId : existing.labOwnerUserId,
            assignedProfessional: assignedProfessional ? (assignedProfessional as any) : undefined,
            serviceOtp: startOtp,
            serviceOtpHash: startOtp,
          },
        });

        if (cas.count === 0) {
          return null;
        }

        await tx.bookingProviderResponse.upsert({
          where: { bookingId_providerId: { bookingId: id, providerId: userId } },
          update: { status: ProviderResponseStatus.ACCEPTED, respondedAt: new Date() },
          create: { bookingId: id, providerId: userId, status: ProviderResponseStatus.ACCEPTED, respondedAt: new Date() },
        });

        await tx.bookingStatusHistory.create({
          data: {
            bookingId: id,
            status: BookingStatus.ACCEPTED,
            changedBy: userId,
            notes: `Booking accepted by ${role.toLowerCase()}`,
          },
        });

        const fresh = await tx.booking.findUnique({ where: { id }, include: { items: true, statusHistory: true } });

        await writeOutboxEvent(tx, {
          eventType: 'booking.accepted',
          aggregateId: id,
          payload: {
            bookingId: id,
            bookingNumber: existing.bookingNumber,
            customerId: existing.customerId,
            providerId: role === 'PROVIDER' ? userId : existing.providerId,
            labOwnerUserId: role === 'LAB' ? userId : existing.labOwnerUserId,
            assignedProfessional: assignedProfessional || null,
            acceptedAt: new Date().toISOString(),
          },
        });

        return fresh;
      });

      if (!updated) {
        return res.status(409).json({
          success: false,
          code: 'BOOKING_ALREADY_CLAIMED',
          message: 'This booking has already been accepted or closed.',
        });
      }

      return res.json({
        success: true,
        message: 'Booking accepted successfully',
        booking: serializeBooking(updated, { hideOtp: true }),
      });
    } catch (err) {
      return next(err);
    }
  };

  rejectBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const reason = req.body?.reason ? String(req.body.reason) : 'Declined by provider';
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });

      const existing = await this.prisma.booking.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ success: false, message: 'Booking not found' });

      const claimable: BookingStatus[] = [BookingStatus.REQUESTED, BookingStatus.SEARCHING, BookingStatus.PENDING];
      if (!claimable.includes(existing.status)) {
        return res.status(400).json({ success: false, message: `Cannot reject booking in status ${existing.status}` });
      }

      const isTargeted = existing.providerId === userId || existing.labOwnerUserId === userId || existing.labId === userId;
      const updated = await this.prisma.$transaction(async (tx) => {
        await tx.bookingProviderResponse.upsert({
          where: { bookingId_providerId: { bookingId: id, providerId: userId } },
          update: { status: ProviderResponseStatus.REJECTED, rejectionReason: reason, respondedAt: new Date() },
          create: {
            bookingId: id,
            providerId: userId,
            status: ProviderResponseStatus.REJECTED,
            rejectionReason: reason,
            respondedAt: new Date(),
          },
        });

        if (!isTargeted) {
          return existing;
        }

        const b = await tx.booking.update({
          where: { id },
          data: {
            status: BookingStatus.REJECTED,
            rejectedAt: new Date(),
            rejectionReason: reason,
            rejectedBy: userId,
            statusHistory: {
              create: {
                status: BookingStatus.REJECTED,
                changedBy: userId,
                notes: reason,
              },
            },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'booking.rejected',
          aggregateId: id,
          payload: {
            bookingId: id,
            bookingNumber: existing.bookingNumber,
            customerId: existing.customerId,
            rejectedBy: userId,
            reason,
          },
        });
        return b;
      });

      return res.json({
        success: true,
        message: isTargeted ? 'Booking rejected' : 'Booking declined for your queue',
        booking: serializeBooking(updated, { hideOtp: true }),
      });
    } catch (err) {
      return next(err);
    }
  };

  markProviderArrived = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      if (!this.isAssignedWorkerOrOwner(booking, req)) {
        return res.status(403).json({ success: false, message: 'Only the assigned provider/staff can mark arrival.' });
      }
      const arrivalAllowed: BookingStatus[] = [BookingStatus.ACCEPTED, BookingStatus.ASSIGNED, BookingStatus.ON_THE_WAY];
      if (!arrivalAllowed.includes(booking.status)) {
        return res.status(400).json({ success: false, message: `Arrival cannot be marked in status ${booking.status}` });
      }

      const now = new Date();
      const updated = await this.prisma.$transaction(async (tx) => {
        const b = await tx.booking.update({
          where: { id },
          data: {
            status: BookingStatus.ON_THE_WAY,
            providerArrivedAt: booking.providerArrivedAt || now,
            statusHistory: {
              create: {
                status: BookingStatus.ON_THE_WAY,
                changedBy: req.user!.id,
                notes: 'Provider arrived at patient location',
              },
            },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'booking.provider_arrived',
          aggregateId: id,
          payload: {
            bookingId: id,
            bookingNumber: booking.bookingNumber,
            customerId: booking.customerId,
            providerArrivedAt: (b.providerArrivedAt || now).toISOString(),
          },
        });
        return b;
      });

      return res.json({
        success: true,
        message: 'Arrival marked successfully',
        booking: serializeBooking(updated, { hideOtp: true }),
      });
    } catch (err) {
      return next(err);
    }
  };

  startBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const otpInput = String(req.body?.otp || req.body?.serviceOtp || '').trim();
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      if (!this.isAssignedWorkerOrOwner(booking, req)) {
        return res.status(403).json({ success: false, message: 'Only the assigned provider/staff can start this service.' });
      }
      const startAllowed: BookingStatus[] = [BookingStatus.ACCEPTED, BookingStatus.ASSIGNED, BookingStatus.ON_THE_WAY];
      if (!startAllowed.includes(booking.status)) {
        return res.status(400).json({ success: false, message: `Cannot start service in status ${booking.status}` });
      }
      if (!otpInput || otpInput !== String(booking.serviceOtp || '')) {
        return res.status(400).json({ success: false, code: 'INVALID_OTP', message: 'Invalid 4-digit booking start OTP.' });
      }

      const now = new Date();
      const updated = await this.prisma.$transaction(async (tx) => {
        const b = await tx.booking.update({
          where: { id },
          data: {
            status: BookingStatus.IN_PROGRESS,
            providerArrivedAt: booking.providerArrivedAt || now,
            serviceStartedAt: now,
            statusHistory: {
              create: {
                status: BookingStatus.IN_PROGRESS,
                changedBy: req.user!.id,
                notes: 'Service started after 4-digit customer OTP verification',
              },
            },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'booking.started',
          aggregateId: id,
          payload: {
            bookingId: id,
            bookingNumber: booking.bookingNumber,
            customerId: booking.customerId,
            providerId: booking.assignedProviderId || booking.providerId,
            serviceStartedAt: now.toISOString(),
          },
        });
        return b;
      });

      return res.json({
        success: true,
        message: 'OTP verified and service started',
        booking: serializeBooking(updated, { hideOtp: true }),
      });
    } catch (err) {
      return next(err);
    }
  };

  completeBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      if (!this.isAssignedWorkerOrOwner(booking, req)) {
        return res.status(403).json({ success: false, message: 'Only the assigned provider/staff can complete this service.' });
      }
      const completeAllowed: BookingStatus[] = [
        BookingStatus.IN_PROGRESS,
        BookingStatus.SAMPLE_COLLECTED,
        BookingStatus.REPORTS_PENDING,
      ];
      if (!completeAllowed.includes(booking.status)) {
        return res.status(400).json({
          success: false,
          message: `Service must be IN_PROGRESS (or sample collected) before completion (current: ${booking.status}).`,
        });
      }

      // Require payment acceptance (Cash, Bank Transfer, or UPI QR) before marking service completed!
      const now = new Date();
      const reqMethod = String(req.body?.paymentMethod || '').toUpperCase();
      const reqUtr = String(req.body?.utrNumber || req.body?.paymentReference || '').trim();
      const cashCollected = Boolean(req.body?.cashCollected) || reqMethod === 'CASH';
      const onlineSubmitted =
        (reqMethod === 'UPI' || reqMethod === 'QR' || reqMethod === 'BANK' || reqMethod === 'BANK_TRANSFER') &&
        reqUtr.length >= 8;

      if (booking.paymentStatus !== 'PAID' && !cashCollected && !onlineSubmitted) {
        return res.status(400).json({
          success: false,
          code: 'PAYMENT_REQUIRED_BEFORE_COMPLETE',
          message: 'Please accept payment via Cash, Bank Transfer, or UPI QR before marking this service completed.',
        });
      }

      const targetStatus =
        booking.paymentStatus === 'PAID' || cashCollected ? BookingStatus.COMPLETED : BookingStatus.PAYMENT_PENDING;
      const resolvedPaidAt = cashCollected ? booking.paidAt || now : booking.paidAt;
      const resolvedPaymentMethod = cashCollected
        ? 'CASH'
        : reqMethod === 'BANK' || reqMethod === 'BANK_TRANSFER'
          ? 'BANK_TRANSFER'
          : onlineSubmitted
            ? 'UPI'
            : 'ONLINE';

      const updated = await this.prisma.$transaction(async (tx) => {
        const b = await tx.booking.update({
          where: { id },
          data: {
            status: targetStatus,
            paymentStatus: cashCollected ? 'PAID' : booking.paymentStatus,
            paidAt: resolvedPaidAt,
            serviceCompletedAt: now,
            sampleCollectionStatus: booking.labId ? 'COMPLETED' : booking.sampleCollectionStatus,
            statusHistory: {
              create: {
                status: targetStatus,
                changedBy: req.user!.id,
                notes: cashCollected
                  ? 'Service completed with cash collected by provider'
                  : onlineSubmitted
                    ? `Payment reference ${reqUtr} (${resolvedPaymentMethod}) submitted — verification pending by admin`
                    : 'Service completed with verified payment',
              },
            },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'booking.completed',
          aggregateId: id,
          payload: {
            bookingId: id,
            bookingNumber: b.bookingNumber,
            customerId: b.customerId,
            providerId: b.assignedProviderId || b.providerId || b.labOwnerUserId,
            labId: b.labId,
            totalAmount: toNum(b.totalAmount),
            platformCommission: toNum(b.platformCommission),
            providerAmount: toNum(b.providerAmount),
            paymentMethod: resolvedPaymentMethod,
            paymentStatus: b.paymentStatus,
            cashCollected,
            utrNumber: onlineSubmitted ? reqUtr : undefined,
            paidAt: resolvedPaidAt ? resolvedPaidAt.toISOString() : null,
            serviceCompletedAt: now.toISOString(),
          },
        });
        return b;
      });

      return res.json({
        success: true,
        message: cashCollected || booking.paymentStatus === 'PAID'
          ? 'Payment accepted and service marked as completed.'
          : 'Payment reference recorded (Verification pending by Admin).',
        booking: serializeBooking(updated, { hideOtp: true }),
      });
    } catch (err) {
      return next(err);
    }
  };

  cancelBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const reason = req.body?.reason ? String(req.body.reason) : 'Cancelled by user';
      const role = req.user!.role.toUpperCase();
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });

      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      if (!this.canViewBooking(booking, req)) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }

      if (COMPLETED_STATUSES.includes(booking.status) || booking.status === BookingStatus.CANCELLED) {
        return res.status(400).json({ success: false, message: `Booking already in terminal state ${booking.status}` });
      }

      if (role === 'CUSTOMER') {
        if (booking.status === BookingStatus.IN_PROGRESS) {
          return res.status(400).json({
            success: false,
            code: 'SERVICE_ALREADY_STARTED',
            message: 'Cancellation is not allowed once service has started. Please raise a dispute if there is an issue.',
          });
        }
        if (booking.providerArrivedAt) {
          return res.status(400).json({
            success: false,
            code: 'PROVIDER_ARRIVED_USE_DISPUTE',
            message: 'Provider has already arrived at your location. Normal cancellation is locked; please raise a complaint/dispute.',
          });
        }
      }

      const now = new Date();
      const wasAcceptedBeforeCancel =
        Boolean(booking.providerId || booking.assignedProviderId) &&
        booking.status !== BookingStatus.REQUESTED &&
        booking.status !== BookingStatus.SEARCHING;

      const cancelledByRoleEnum: CancelledByRole =
        role === 'ADMIN'
          ? CancelledByRole.ADMIN
          : role === 'PROVIDER' || role === 'LAB'
            ? CancelledByRole.PROVIDER
            : CancelledByRole.CUSTOMER;

      const updated = await this.prisma.$transaction(async (tx) => {
        const b = await tx.booking.update({
          where: { id },
          data: {
            status: BookingStatus.CANCELLED,
            planStatus: booking.isRecurringParent ? PlanStatus.CANCELLED : booking.planStatus,
            cancelledAt: now,
            cancelledBy: req.user!.id,
            cancelledByRole: cancelledByRoleEnum,
            cancellationReason: reason,
            statusHistory: {
              create: {
                status: BookingStatus.CANCELLED,
                changedBy: req.user!.id,
                notes: reason,
              },
            },
          },
        });

        if (booking.isRecurringParent && req.body?.cancelChildSessions !== false) {
          await tx.booking.updateMany({
            where: {
              parentBookingId: id,
              status: { in: UPCOMING_STATUSES },
            },
            data: {
              status: BookingStatus.CANCELLED,
              cancelledAt: now,
              cancelledBy: req.user!.id,
              cancelledByRole: cancelledByRoleEnum,
              cancellationReason: `Parent recurring plan cancelled: ${reason}`,
            },
          });
        }

        await writeOutboxEvent(tx, {
          eventType: 'booking.cancelled',
          aggregateId: id,
          payload: {
            bookingId: id,
            bookingNumber: b.bookingNumber,
            customerId: b.customerId,
            providerId: b.assignedProviderId || b.providerId,
            cancelledBy: req.user!.id,
            cancelledByRole: role,
            reason,
            wasAcceptedBeforeCancel,
            providerArrivedAt: b.providerArrivedAt?.toISOString() || null,
            paymentStatus: b.paymentStatus,
            totalAmount: toNum(b.totalAmount),
            cancelledAt: now.toISOString(),
          },
        });
        return b;
      });

      return res.json({
        success: true,
        message: 'Booking cancelled successfully',
        booking: serializeBooking(updated, { hideOtp: role !== 'CUSTOMER' && role !== 'ADMIN' }),
      });
    } catch (err) {
      return next(err);
    }
  };

  rescheduleBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { bookingDate, timeSlot, startTime, endTime } = req.body || {};
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      if (!bookingDate || (!timeSlot?.startTime && !startTime)) {
        return res.status(400).json({ success: false, message: 'New bookingDate and startTime are required' });
      }

      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      if (booking.customerId !== req.user!.id && req.user!.role.toUpperCase() !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Only customer or admin can reschedule' });
      }
      if (req.user!.role.toUpperCase() !== 'ADMIN') {
        const slotCheck = validateBookingDateTimeIST(String(bookingDate), String(timeSlot?.startTime || startTime));
        if (!slotCheck.valid) {
          return res.status(400).json({ success: false, message: slotCheck.message });
        }
      }
      if (booking.providerArrivedAt || booking.status === BookingStatus.IN_PROGRESS || COMPLETED_STATUSES.includes(booking.status)) {
        return res.status(400).json({ success: false, message: 'Booking can no longer be rescheduled.' });
      }

      const updated = await this.prisma.booking.update({
        where: { id },
        data: {
          bookingDate: String(bookingDate),
          startTime: String(timeSlot?.startTime || startTime),
          endTime: String(timeSlot?.endTime || endTime || booking.endTime),
          rescheduledFrom: {
            bookingDate: booking.bookingDate,
            startTime: booking.startTime,
            endTime: booking.endTime,
            rescheduledAt: new Date().toISOString(),
          } as any,
          statusHistory: {
            create: {
              status: booking.status,
              changedBy: req.user!.id,
              notes: `Rescheduled to ${bookingDate} ${timeSlot?.startTime || startTime}`,
            },
          },
        },
      });

      return res.json({ success: true, message: 'Booking rescheduled', booking: serializeBooking(updated) });
    } catch (err) {
      return next(err);
    }
  };

  updateBookingStatus = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const targetRaw = String(req.body?.status || '').trim().toUpperCase();
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      if (!(targetRaw in BookingStatus)) {
        return res.status(400).json({ success: false, message: `Unsupported status '${targetRaw}'` });
      }

      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      if (!this.isAssignedWorkerOrOwner(booking, req)) {
        return res.status(403).json({ success: false, message: 'Not authorized to change booking status' });
      }

      const target = targetRaw as BookingStatus;
      const allowed = ALLOWED_TRANSITIONS[booking.status] || [];
      if (req.user!.role.toUpperCase() !== 'ADMIN' && !allowed.includes(target)) {
        return res.status(400).json({
          success: false,
          message: `Invalid state transition from ${booking.status} to ${target}`,
        });
      }

      const updated = await this.prisma.$transaction(async (tx) => {
        const b = await tx.booking.update({
          where: { id },
          data: {
            status: target,
            statusHistory: {
              create: {
                status: target,
                changedBy: req.user!.id,
                notes: req.body?.notes ? String(req.body.notes) : `Status updated to ${target}`,
              },
            },
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'booking.status_changed',
          aggregateId: id,
          payload: { bookingId: id, customerId: b.customerId, status: target },
        });
        return b;
      });

      return res.json({ success: true, booking: serializeBooking(updated, { hideOtp: req.user!.role.toUpperCase() !== 'ADMIN' }) });
    } catch (err) {
      return next(err);
    }
  };

  assignEmployeeToBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { employeeId, memberId } = req.body || {};
      const targetId = String(employeeId || memberId || '');
      if (!UUID_REGEX.test(id) || !UUID_REGEX.test(targetId)) {
        return res.status(400).json({ success: false, message: 'Valid booking UUID and employeeId UUID are required' });
      }

      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

      const userId = req.user!.id;
      const role = req.user!.role.toUpperCase();
      if (role !== 'ADMIN' && booking.labOwnerUserId !== userId && booking.labId !== userId) {
        return res.status(403).json({ success: false, message: 'Only the Lab Owner or Admin can assign employees to this booking.' });
      }

      const actor = await this.getDirectoryActorSummary(targetId);
      const emp = actor?.employee;
      if (!emp) {
        return res.status(404).json({ success: false, message: 'Employee profile not found in directory' });
      }
      if (!emp.isActive || !emp.isVerified) {
        return res.status(400).json({
          success: false,
          code: 'EMPLOYEE_NOT_VERIFIED_OR_INACTIVE',
          message: 'Only active and verified phlebotomist employees can be assigned to bookings.',
        });
      }

      const assignedProfessional = {
        name: emp.fullName || emp.name,
        photoUrl: emp.profilePhotoUrl || null,
        employeeCode: emp.employeeCode,
        role: 'LAB_EMPLOYEE',
        category: emp.professionalCategory || 'Phlebotomist',
        qualification: emp.qualification || null,
        experienceYears: emp.experienceYears || null,
        specialization: emp.specialization || null,
        phone: emp.phone || '',
        verified: true,
      };

      const updated = await this.prisma.$transaction(async (tx) => {
        const b = await tx.booking.update({
          where: { id },
          data: {
            assignedEmployeeId: emp.userId,
            assignedProviderId: emp.userId,
            assignedEmployeeDetails: assignedProfessional as any,
            assignedProfessional: assignedProfessional as any,
            employeeAcceptanceStatus: EmployeeAcceptanceStatus.PENDING,
            status: BookingStatus.ASSIGNED,
            sampleCollectionStatus: 'ASSIGNED',
            assignmentHistory: {
              create: {
                employeeId: emp.userId,
                employeeCode: emp.employeeCode || null,
                employeeName: assignedProfessional.name,
                action: AssignmentAction.ASSIGNED,
                actorUserId: userId,
                reason: `Assigned employee ${emp.employeeCode || ''}`.trim(),
              },
            },
            statusHistory: {
              create: {
                status: BookingStatus.ASSIGNED,
                changedBy: userId,
                notes: `Assigned phlebotomist ${assignedProfessional.name}`,
              },
            },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'booking.employee_assigned',
          aggregateId: id,
          payload: {
            bookingId: id,
            bookingNumber: b.bookingNumber,
            customerId: b.customerId,
            employeeUserId: emp.userId,
            employeeCode: emp.employeeCode,
            assignedProfessional,
          },
        });
        return b;
      });

      return res.json({
        success: true,
        message: `Assigned ${assignedProfessional.name} to booking`,
        booking: serializeBooking(updated, { hideOtp: true }),
      });
    } catch (err) {
      return next(err);
    }
  };

  assignTeamMemberToBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { teamMemberId, memberId } = req.body || {};
      const targetId = String(teamMemberId || memberId || '');
      if (!UUID_REGEX.test(id) || !UUID_REGEX.test(targetId)) {
        return res.status(400).json({ success: false, message: 'Valid booking UUID and teamMemberId UUID are required' });
      }

      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

      const userId = req.user!.id;
      if (req.user!.role.toUpperCase() !== 'ADMIN' && booking.providerId !== userId && booking.clinicId !== userId) {
        return res.status(403).json({ success: false, message: 'Only the owning provider/clinic can assign team members.' });
      }

      const actorRes = await callInternalJson<{ success: boolean; teamMember?: any }>(
        `${bookingConfig.directoryServiceUrl}/api/v1/directory/internal/team-member/${encodeURIComponent(targetId)}`
      );
      const tm = actorRes.data?.teamMember;
      if (!tm) {
        return res.status(404).json({ success: false, message: 'Team member not found in directory' });
      }
      if (!tm.isActive || tm.verificationStatus !== 'VERIFIED') {
        return res.status(400).json({
          success: false,
          code: 'TEAM_MEMBER_NOT_VERIFIED',
          message: 'Only active and verified team members can be assigned to home visits.',
        });
      }

      const assignedProfessional = {
        name: tm.fullName,
        photoUrl: tm.profilePhotoUrl || null,
        role: 'TEAM_MEMBER',
        category: tm.professionalCategory,
        qualification: tm.qualification,
        experienceYears: tm.experienceYears,
        specialization: tm.specialization,
        phone: tm.phone,
        verified: true,
      };

      const updated = await this.prisma.$transaction(async (tx) => {
        const b = await tx.booking.update({
          where: { id },
          data: {
            assignedTeamMemberId: tm.id,
            assignedProfessional: assignedProfessional as any,
            assignmentHistory: {
              create: {
                employeeId: tm.id,
                employeeName: tm.fullName,
                action: AssignmentAction.ASSIGNED,
                actorUserId: userId,
                reason: 'Assigned verified team member for home visit',
              },
            },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'booking.team_member_assigned',
          aggregateId: id,
          payload: {
            bookingId: id,
            bookingNumber: b.bookingNumber,
            customerId: b.customerId,
            assignedProfessional,
          },
        });
        return b;
      });

      return res.json({
        success: true,
        message: 'Team member assigned successfully',
        booking: serializeBooking(updated, { hideOtp: true }),
      });
    } catch (err) {
      return next(err);
    }
  };

  private async assertVerifiedLabEmployee(req: BookingAuthRequest, res: Response): Promise<boolean> {
    if (String(req.user?.role || '').toUpperCase() === 'ADMIN') return true;
    const empUserId = req.user!.id;
    const resp = await callInternalJson<any>(
      `${bookingConfig.directoryServiceUrl}/api/v1/directory/internal/employee/${empUserId}/status`,
      { method: 'GET' }
    );
    if (!resp.ok) {
      res.status(resp.status === 404 ? 403 : 503).json({
        success: false,
        message:
          resp.status === 404
            ? 'Lab employee profile not found.'
            : 'Unable to verify lab employee status right now.',
      });
      return false;
    }
    if (!resp.data?.isActive || resp.data?.isSuspended) {
      res.status(403).json({
        success: false,
        message: 'Your Lab Employee account is currently inactive or suspended.',
      });
      return false;
    }
    if (!resp.data?.isVerified) {
      res.status(403).json({
        success: false,
        message: 'Your Lab Employee account is pending verification and cannot view or accept bookings yet.',
      });
      return false;
    }
    return true;
  }

  getEmployeeAssignedBookings = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      if (!(await this.assertVerifiedLabEmployee(req, res))) return;
      const empUserId = req.user!.id;
      const bookings = await this.prisma.booking.findMany({
        where: { assignedEmployeeId: empUserId },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      return res.json({
        success: true,
        bookings: bookings.map((b) => serializeBooking(b, { hideOtp: true, hideFinancials: true })),
      });
    } catch (err) {
      return next(err);
    }
  };

  employeeAcceptBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      if (!(await this.assertVerifiedLabEmployee(req, res))) return;
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking || booking.assignedEmployeeId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Booking not assigned to you' });
      }
      const updated = await this.prisma.booking.update({
        where: { id },
        data: {
          status: BookingStatus.ACCEPTED,
          employeeAcceptanceStatus: EmployeeAcceptanceStatus.ACCEPTED,
          sampleCollectionStatus: 'ACCEPTED',
          assignmentHistory: {
            create: {
              employeeId: req.user!.id,
              employeeName: (booking.assignedProfessional as any)?.name || 'Employee',
              action: AssignmentAction.ACCEPTED,
              actorUserId: req.user!.id,
            },
          },
          statusHistory: {
            create: { status: BookingStatus.ACCEPTED, changedBy: req.user!.id, notes: 'Accepted by assigned phlebotomist' },
          },
        },
      });
      return res.json({ success: true, booking: serializeBooking(updated, { hideOtp: true, hideFinancials: true }) });
    } catch (err) {
      return next(err);
    }
  };

  employeeRejectBooking = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      if (!(await this.assertVerifiedLabEmployee(req, res))) return;
      const { id } = req.params;
      const reason = String(req.body?.reason || 'Unable to attend sample collection');
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking || booking.assignedEmployeeId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Booking not assigned to you' });
      }
      const updated = await this.prisma.booking.update({
        where: { id },
        data: {
          assignedEmployeeId: null,
          employeeAcceptanceStatus: EmployeeAcceptanceStatus.REJECTED,
          sampleCollectionStatus: 'EMPLOYEE_REJECTED',
          status: BookingStatus.REQUESTED,
          assignmentHistory: {
            create: {
              employeeId: req.user!.id,
              employeeName: (booking.assignedProfessional as any)?.name || 'Employee',
              action: AssignmentAction.REJECTED,
              actorUserId: req.user!.id,
              reason,
            },
          },
          statusHistory: { create: { status: BookingStatus.REQUESTED, changedBy: req.user!.id, notes: `Employee declined: ${reason}` } },
        },
      });
      return res.json({ success: true, booking: serializeBooking(updated, { hideOtp: true, hideFinancials: true }) });
    } catch (err) {
      return next(err);
    }
  };

  employeeUpdateCollectionStatus = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      if (!(await this.assertVerifiedLabEmployee(req, res))) return;
      const { id } = req.params;
      const { sampleCollectionStatus, status } = req.body || {};
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking || booking.assignedEmployeeId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Booking not assigned to you' });
      }
      const nextStatus =
        status && String(status).toUpperCase() in BookingStatus ? (String(status).toUpperCase() as BookingStatus) : booking.status;
      const updated = await this.prisma.booking.update({
        where: { id },
        data: {
          status: nextStatus,
          sampleCollectionStatus: sampleCollectionStatus ? String(sampleCollectionStatus).toUpperCase() : booking.sampleCollectionStatus,
          statusHistory: {
            create: {
              status: nextStatus,
              changedBy: req.user!.id,
              notes: `Sample collection status updated: ${sampleCollectionStatus || nextStatus}`,
            },
          },
        },
      });
      return res.json({ success: true, booking: serializeBooking(updated, { hideOtp: true, hideFinancials: true }) });
    } catch (err) {
      return next(err);
    }
  };

  updateBookingLocation = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const lat = Number(req.body?.latitude ?? req.body?.lat);
      const lng = Number(req.body?.longitude ?? req.body?.lng);
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return res.status(400).json({ success: false, message: 'Valid latitude and longitude coordinates are required' });
      }

      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      if (!this.isAssignedWorkerOrOwner(booking, req)) {
        return res.status(403).json({ success: false, message: 'Only the assigned worker can publish live coordinates' });
      }

      const addr = (booking.serviceAddress as any) || {};
      const destLat = Number(addr.latitude ?? addr.lat ?? addr.location?.coordinates?.[1]);
      const destLng = Number(addr.longitude ?? addr.lng ?? addr.location?.coordinates?.[0]);
      const distanceMeters =
        Number.isFinite(destLat) && Number.isFinite(destLng) ? calculateDistanceMeters(lat, lng, destLat, destLng) : null;
      const distanceLabel = distanceMeters !== null ? formatDistanceLabel(distanceMeters) : null;
      const now = new Date();

      const tracking = await this.prisma.$transaction(async (tx) => {
        const upserted = await tx.bookingLiveTracking.upsert({
          where: { bookingId: id },
          update: {
            providerLatitude: lat,
            providerLongitude: lng,
            providerHeading: req.body?.heading != null ? Number(req.body.heading) : null,
            providerSpeed: req.body?.speed != null ? Number(req.body.speed) : null,
            providerUpdatedAt: now,
            distanceMeters,
            distanceFormatted: distanceLabel,
            isSharingActive: true,
            lastActiveAt: now,
          },
          create: {
            bookingId: id,
            providerLatitude: lat,
            providerLongitude: lng,
            providerHeading: req.body?.heading != null ? Number(req.body.heading) : null,
            providerSpeed: req.body?.speed != null ? Number(req.body.speed) : null,
            providerUpdatedAt: now,
            distanceMeters,
            distanceFormatted: distanceLabel,
            isSharingActive: true,
            lastActiveAt: now,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'booking.location_updated',
          aggregateId: id,
          payload: {
            bookingId: id,
            customerId: booking.customerId,
            providerId: req.user!.id,
            latitude: lat,
            longitude: lng,
            distanceMeters,
            distanceLabel,
            recordedAt: now.toISOString(),
          },
        });

        return upserted;
      });

      return res.json({
        success: true,
        location: {
          bookingId: tracking.bookingId,
          providerId: req.user!.id,
          latitude: tracking.providerLatitude,
          longitude: tracking.providerLongitude,
          heading: tracking.providerHeading,
          speed: tracking.providerSpeed,
          distanceMeters: tracking.distanceMeters,
          distanceLabel: tracking.distanceFormatted,
          recordedAt: tracking.providerUpdatedAt,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getBookingLiveLocation = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      if (!this.canViewBooking(booking, req)) return res.status(403).json({ success: false, message: 'Access denied' });

      const latest = await this.prisma.bookingLiveTracking.findUnique({
        where: { bookingId: id },
      });

      return res.json({
        success: true,
        location: latest
          ? {
              bookingId: latest.bookingId,
              providerId: booking.assignedProviderId || booking.providerId,
              latitude: latest.providerLatitude,
              longitude: latest.providerLongitude,
              heading: latest.providerHeading,
              speed: latest.providerSpeed,
              distanceMeters: latest.distanceMeters,
              distanceLabel: latest.distanceFormatted,
              recordedAt: latest.providerUpdatedAt || latest.lastActiveAt,
            }
          : null,
      });
    } catch (err) {
      return next(err);
    }
  };

  // --- Internal Service-to-Service Endpoints ---
  getInternalBookingById = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const booking = await this.prisma.booking.findUnique({ where: { id }, include: { items: true } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      return res.json({ success: true, booking: serializeBooking(booking) });
    } catch (err) {
      return next(err);
    }
  };

  updateInternalPaymentStatus = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { paymentStatus, gatewayOrderId, gatewayPaymentId, markPaid } = req.body || {};
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });

      const booking = await this.prisma.booking.findUnique({ where: { id } });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

      let nextStatus = booking.status;
      if (paymentStatus === 'PAID' || markPaid) {
        if (
          booking.status === BookingStatus.COMPLETED ||
          booking.status === BookingStatus.PAYMENT_PENDING ||
          booking.status === BookingStatus.IN_PROGRESS
        ) {
          nextStatus = BookingStatus.PAID;
        }
      }

      const updated = await this.prisma.booking.update({
        where: { id },
        data: {
          paymentStatus: paymentStatus ? String(paymentStatus) : booking.paymentStatus,
          status: nextStatus,
          gatewayOrderId: gatewayOrderId || booking.gatewayOrderId,
          gatewayPaymentId: gatewayPaymentId || booking.gatewayPaymentId,
          paidAt: paymentStatus === 'PAID' ? booking.paidAt || new Date() : booking.paidAt,
        },
      });
      return res.json({ success: true, booking: serializeBooking(updated) });
    } catch (err) {
      return next(err);
    }
  };

  getInternalReportableTargets = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = String(req.query.userId || '');
      const role = String(req.query.role || 'CUSTOMER').toUpperCase();
      if (!UUID_REGEX.test(userId)) return res.status(400).json({ success: false, message: 'Valid userId required' });

      const where =
        role === 'PROVIDER'
          ? { OR: [{ providerId: userId }, { assignedProviderId: userId }] }
          : role === 'LAB'
            ? { OR: [{ labOwnerUserId: userId }, { labId: userId }] }
            : { customerId: userId };

      const bookings = await this.prisma.booking.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      return res.json({
        success: true,
        targets: bookings.map((b) => ({
          bookingId: b.id,
          bookingNumber: b.bookingNumber,
          bookingDate: b.bookingDate,
          status: b.status,
          customerId: b.customerId,
          customerName: (b.customerDetails as any)?.name || 'Patient',
          providerId: b.assignedProviderId || b.providerId,
          labId: b.labId,
          labOwnerUserId: b.labOwnerUserId,
          assignedProfessionalName: (b.assignedProfessional as any)?.name || null,
        })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getInternalUserActiveCount = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.params;
      if (!UUID_REGEX.test(userId)) {
        return res.status(400).json({ success: false, message: 'Valid userId UUID required' });
      }
      const activeCount = await this.prisma.booking.count({
        where: {
          OR: [{ customerId: userId }, { providerId: userId }, { assignedProviderId: userId }],
          status: { in: [BookingStatus.PENDING, BookingStatus.ACCEPTED, BookingStatus.ASSIGNED, BookingStatus.ON_THE_WAY, BookingStatus.IN_PROGRESS] },
        },
      });
      return res.json({ success: true, activeCount });
    } catch (err) {
      return next(err);
    }
  };

  getInternalUserBookings = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.params;
      if (!UUID_REGEX.test(userId)) {
        return res.status(400).json({ success: false, message: 'Valid userId UUID required' });
      }
      const bookings = await this.prisma.booking.findMany({
        where: {
          OR: [{ customerId: userId }, { providerId: userId }, { assignedProviderId: userId }, { labOwnerUserId: userId }],
        },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return res.json({
        success: true,
        count: bookings.length,
        bookings: bookings.map((b) => serializeBooking(b)),
      });
    } catch (err) {
      return next(err);
    }
  };
}
