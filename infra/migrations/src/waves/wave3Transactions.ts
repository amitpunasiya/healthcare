import { Db } from 'mongodb';
import path from 'path';
import { v5 as uuidv5 } from 'uuid';
import { VITLOJAS_MIGRATION_NAMESPACE, resolveCanonicalLabIds } from '../lib/idMapper';
import { EtlCheckpointStore, runWithCheckpoint } from '../lib/etlCheckpoint';
import {
  DomainPgPools,
  enumOrDefault,
  mongoIdToUuid,
  toDecimalString,
  toSafeDate,
  toSafeFloat,
  toSafeInt,
  toTextArray,
} from '../lib/pgPools';

function deterministicUuid(key: string): string {
  return uuidv5(`vitlojas:child:${key}`, VITLOJAS_MIGRATION_NAMESPACE);
}

const BOOKING_STATUSES = [
  'REQUESTED',
  'SEARCHING',
  'PENDING',
  'ACCEPTED',
  'ASSIGNED',
  'ON_THE_WAY',
  'SAMPLE_COLLECTED',
  'REPORTS_PENDING',
  'REJECTED',
  'IN_PROGRESS',
  'COMPLETED',
  'PAYMENT_PENDING',
  'PAID',
  'NO_PROVIDER_FOUND',
  'CANCELLED',
  'NO_SHOW',
] as const;

export interface QuarantinedRecordLog {
  collection: string;
  mongoId: string;
  reason: string;
  details: Record<string, unknown>;
}

export interface NotificationOrphanWarning {
  mongoId: string;
  type: string;
  missingUserId: string | null;
  missingBookingId: string | null;
}

export interface SettlementPaymentResolution {
  paymentId: string | null;
  payPaidAt: Date | null;
  nulledOrphanPayment: boolean;
  missingPaymentMongoId: string | null;
}

/**
 * Resolves a settlement's optional payment link cleanly: preserves valid payment UUIDs,
 * nulls missing payment references only when PostgreSQL `settlements.payment_id` is nullable,
 * and throws if an orphaned payment reference hits a NOT NULL constraint.
 */
export function resolveSettlementPaymentLink(params: {
  rawPaymentId: unknown;
  validPaymentIds: Set<string>;
  paymentIdNullable: boolean;
  paymentPaidAtById: Map<string, Date>;
}): SettlementPaymentResolution {
  const candidatePayId = mongoIdToUuid('payments', params.rawPaymentId);
  if (!candidatePayId) {
    return { paymentId: null, payPaidAt: null, nulledOrphanPayment: false, missingPaymentMongoId: null };
  }

  if (params.validPaymentIds.has(candidatePayId)) {
    return {
      paymentId: candidatePayId,
      payPaidAt: params.paymentPaidAtById.get(candidatePayId) || null,
      nulledOrphanPayment: false,
      missingPaymentMongoId: null,
    };
  }

  if (!params.paymentIdNullable) {
    throw new Error(
      `Cannot null orphan settlement paymentId=${String(params.rawPaymentId)}: db_payment.settlements.payment_id is NOT NULL.`
    );
  }

  return {
    paymentId: null,
    payPaidAt: null,
    nulledOrphanPayment: true,
    missingPaymentMongoId: String(params.rawPaymentId),
  };
}

/**
 * Filters MongoDB policyacceptances against existing policy IDs so orphaned records referencing
 * deleted policies are quarantined with explicit audit logs instead of breaking FK integrity.
 */
export function partitionPolicyAcceptances(
  acceptances: Array<Record<string, any>>,
  validPolicyMongoIds: Set<string>
): {
  valid: Array<Record<string, any>>;
  quarantined: QuarantinedRecordLog[];
} {
  const valid: Array<Record<string, any>> = [];
  const quarantined: QuarantinedRecordLog[] = [];

  for (const pa of acceptances) {
    const rawPolicyId = pa.policyId ? String(pa.policyId) : '';
    if (!rawPolicyId || !validPolicyMongoIds.has(rawPolicyId)) {
      quarantined.push({
        collection: 'policyacceptances',
        mongoId: String(pa._id),
        reason: rawPolicyId
          ? 'ORPHAN_POLICY_REFERENCE_DELETED_IN_MONGO'
          : 'MISSING_POLICY_ID',
        details: {
          userId: pa.userId ? String(pa.userId) : null,
          audience: pa.audience || null,
          policyId: rawPolicyId || null,
          policySlug: pa.policySlug || null,
          policyVersion: pa.policyVersion || null,
        },
      });
      continue;
    }
    valid.push(pa);
  }

  return { valid, quarantined };
}

export async function runWave3TransactionsAndSupport(
  db: Db,
  pools: DomainPgPools,
  checkpoint: EtlCheckpointStore,
  resume: boolean,
  fileChecksumsByBasename = new Map<string, { sha256: string; s3Key: string; bucket: string }>()
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const quarantinedPolicyAcceptances: QuarantinedRecordLog[] = [];
  const notificationOrphanWarnings: NotificationOrphanWarning[] = [];

  // Build LabProfile canonical resolver once
  const labProfiles = await db.collection('labprofiles').find({}, { projection: { _id: 1, userId: 1 } }).toArray();
  const labByProfileId = new Map<string, { profileMongoId: string; userMongoId: string }>();
  const labByUserId = new Map<string, { profileMongoId: string; userMongoId: string }>();
  for (const lp of labProfiles) {
    const entry = { profileMongoId: lp._id.toString(), userMongoId: lp.userId?.toString() || '' };
    labByProfileId.set(entry.profileMongoId.toLowerCase(), entry);
    if (entry.userMongoId) labByUserId.set(entry.userMongoId.toLowerCase(), entry);
  }

  // 1. diagnosticcarts -> db_booking.diagnostic_carts + diagnostic_cart_items
  counts.diagnosticcarts = (
    await runWithCheckpoint(checkpoint, 'diagnosticcarts', resume, async () => {
      const docs = await db.collection('diagnosticcarts').find().toArray();
      for (const c of docs) {
        const id = mongoIdToUuid('diagnosticcarts', c._id)!;
        const resolvedLab = resolveCanonicalLabIds(c.labId, labByProfileId, labByUserId);
        await pools.booking.query(
          `INSERT INTO diagnostic_carts (id, legacy_mongo_id, customer_id, lab_id, subtotal, visiting_charge, coupon_code, coupon_discount, total_amount, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (customer_id) DO UPDATE SET lab_id = EXCLUDED.lab_id, subtotal = EXCLUDED.subtotal, visiting_charge = EXCLUDED.visiting_charge, total_amount = EXCLUDED.total_amount, updated_at = EXCLUDED.updated_at`,
          [
            id,
            c._id.toString(),
            mongoIdToUuid('users', c.customerId)!,
            resolvedLab.labId!,
            toDecimalString(c.subtotal || 0),
            toDecimalString(c.visitingCharge || 0),
            c.couponCode || null,
            toDecimalString(c.couponDiscount || 0),
            toDecimalString(c.totalAmount || 0),
            toSafeDate(c.createdAt) || new Date(),
            toSafeDate(c.updatedAt) || new Date(),
          ]
        );

        await pools.booking.query(`DELETE FROM diagnostic_cart_items WHERE cart_id = $1`, [id]);
        for (let idx = 0; idx < (c.items || []).length; idx++) {
          const item = c.items[idx];
          await pools.booking.query(
            `INSERT INTO diagnostic_cart_items (id, cart_id, service_id, name, service_name, price, original_price, discount_percent, test_category)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [
              deterministicUuid(`cart_item:${c._id}:${idx}`),
              id,
              mongoIdToUuid('services', item.serviceId)!,
              String(item.name || item.serviceName || 'Test'),
              item.serviceName || null,
              toDecimalString(item.price || 0),
              item.originalPrice != null ? toDecimalString(item.originalPrice) : null,
              toDecimalString(item.discountPercent || 0),
              item.testCategory || null,
            ]
          );
        }
      }
      return docs.length;
    })
  ).count;

  // 2. bookings (parents first, then children) + 5 normalized child tables
  counts.bookings = (
    await runWithCheckpoint(checkpoint, 'bookings', resume, async () => {
      const allBookings = await db.collection('bookings').find().toArray();
      const sortedBookings = [
        ...allBookings.filter((b) => !b.parentBookingId),
        ...allBookings.filter((b) => Boolean(b.parentBookingId)),
      ];

      for (const b of sortedBookings) {
        const id = mongoIdToUuid('bookings', b._id)!;
        const resolvedLab = resolveCanonicalLabIds(b.labId, labByProfileId, labByUserId);
        const modeRaw = String(b.serviceMode || 'HOME_VISIT').toUpperCase();
        const mode = modeRaw === 'HOME_SAMPLE_COLLECTION' ? 'HOME_VISIT' : enumOrDefault(modeRaw, ['HOME_VISIT', 'CLINIC_VISIT', 'LAB_VISIT'] as const, 'HOME_VISIT');
        const engRaw = String(b.engagementType || 'ONE_TIME').toUpperCase();
        const eng = engRaw === 'REGULAR_RECURRING' ? 'REGULAR_RECURRING' : 'ONE_TIME';

        await pools.booking.query(
          `INSERT INTO bookings (id, legacy_mongo_id, booking_number, booking_source, created_by_id, customer_id, customer_care_pulse_id, customer_details, provider_id, provider_care_pulse_id, provider_photo_snapshot, assigned_provider_id, clinic_id, lab_id, lab_owner_user_id, service_category_id, service_id, service_mode, engagement_type, assigned_employee_id, assigned_employee_details, assigned_team_member_id, assigned_professional, employee_acceptance_status, sample_collection_status, digital_reports_snapshot, booking_for, patient_type, preferred_provider_gender, booking_plan, plan_type, pricing_rules, is_recurring_parent, parent_booking_id, plan_status, recurring_config, service_address, booking_date, start_time, end_time, base_fee, home_collection_fee, visit_charges, visit_charge_type, discount_fee, total_amount, per_visit_price, scheduled_visits_count, discount_percent, platform_fee, platform_commission, provider_amount, commission_type, commission_rate, commission_fixed_amount, coupon_code, coupon_discount, coupon_allocation, pricing_version, rescheduled_from, nearby_provider_count, service_otp, service_otp_hash, provider_arrived_at, service_started_at, service_completed_at, policy_snapshot, payment_status, gateway_order_id, gateway_payment_id, paid_at, status, has_review, review_id, rebooked_from_booking_id, rejected_at, rejection_reason, rejected_by, cancellation_reason, cancelled_at, cancelled_by, cancelled_by_role, push_notification_dispatched_at, notes, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43,$44,$45,$46,$47,$48,$49,$50,$51,$52,$53,$54,$55,$56,$57,$58,$59,$60,$61,$62,$63,$64,$65,$66,$67,$68,$69,$70,$71,$72,$73,$74,$75,$76,$77,$78,$79,$80,$81,$82,$83,$84,$85,$86)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET status = EXCLUDED.status, payment_status = EXCLUDED.payment_status, paid_at = EXCLUDED.paid_at, total_amount = EXCLUDED.total_amount, provider_amount = EXCLUDED.provider_amount, platform_commission = EXCLUDED.platform_commission, assigned_provider_id = EXCLUDED.assigned_provider_id, updated_at = EXCLUDED.updated_at`,
          [
            id,
            b._id.toString(),
            String(b.bookingNumber || `CP-${b._id.toString().slice(-6).toUpperCase()}`),
            enumOrDefault(b.bookingSource, ['ONLINE', 'MANUAL'] as const, 'ONLINE'),
            mongoIdToUuid('users', b.createdById || b.customerId)!,
            mongoIdToUuid('users', b.customerId)!,
            b.customerCarePulseId || null,
            JSON.stringify(b.customerDetails || {}),
            mongoIdToUuid('users', b.providerId),
            b.providerCarePulseId || null,
            b.providerPhotoSnapshot || null,
            mongoIdToUuid('users', b.assignedProviderId || b.providerId),
            mongoIdToUuid('clinicprofiles', b.clinicId),
            resolvedLab.labId,
            resolvedLab.labOwnerUserId,
            mongoIdToUuid('servicecategories', b.serviceCategoryId)!,
            mongoIdToUuid('services', b.serviceId)!,
            mode,
            eng,
            mongoIdToUuid('diagnosticemployees', b.assignedEmployeeId),
            b.assignedEmployeeDetails ? JSON.stringify(b.assignedEmployeeDetails) : null,
            mongoIdToUuid('providerteammembers', b.assignedTeamMemberId),
            b.assignedProfessional ? JSON.stringify(b.assignedProfessional) : null,
            b.employeeAcceptanceStatus ? enumOrDefault(b.employeeAcceptanceStatus, ['PENDING', 'ACCEPTED', 'REJECTED'] as const, 'PENDING') : null,
            b.sampleCollectionStatus || null,
            JSON.stringify(b.digitalReports || []),
            b.bookingFor ? enumOrDefault(b.bookingFor, ['SELF', 'SOMEONE_ELSE'] as const, 'SELF') : null,
            b.patientType ? enumOrDefault(b.patientType, ['MALE', 'FEMALE', 'CHILD'] as const, 'MALE') : null,
            b.preferredProviderGender ? enumOrDefault(b.preferredProviderGender, ['MALE', 'FEMALE', 'NO_PREFERENCE'] as const, 'NO_PREFERENCE') : null,
            enumOrDefault(b.bookingPlan || b.planType, ['SINGLE', 'WEEKLY', 'MONTHLY'] as const, 'SINGLE'),
            enumOrDefault(b.planType || b.bookingPlan, ['SINGLE', 'WEEKLY', 'MONTHLY'] as const, 'SINGLE'),
            b.pricingRules ? JSON.stringify(b.pricingRules) : null,
            Boolean(b.isRecurringParent),
            mongoIdToUuid('bookings', b.parentBookingId),
            b.planStatus ? enumOrDefault(b.planStatus, ['ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED'] as const, 'ACTIVE') : null,
            b.recurringConfig ? JSON.stringify(b.recurringConfig) : null,
            b.serviceAddress ? JSON.stringify(b.serviceAddress) : null,
            String(b.bookingDate || ''),
            String(b.timeSlot?.startTime || '09:00'),
            String(b.timeSlot?.endTime || '10:00'),
            toDecimalString(b.pricing?.baseFee || 0),
            toDecimalString(b.pricing?.homeCollectionFee || 0),
            toDecimalString(b.pricing?.visitCharges || 0),
            b.pricing?.visitChargeType || 'FREE',
            toDecimalString(b.pricing?.discountFee || 0),
            toDecimalString(b.pricing?.totalAmount || 0),
            b.pricing?.perVisitPrice != null ? toDecimalString(b.pricing.perVisitPrice) : null,
            toSafeInt(b.pricing?.scheduledVisitsCount, 1),
            toDecimalString(b.pricing?.discountPercent || 0),
            toDecimalString(b.pricing?.platformFee || 0),
            toDecimalString(b.pricing?.platformCommission ?? b.pricing?.platformFee ?? 0),
            toDecimalString(b.pricing?.providerAmount || 0),
            String(b.pricing?.commissionType || 'PERCENTAGE'),
            toDecimalString(b.pricing?.commissionRate || 0),
            toDecimalString(b.pricing?.commissionFixedAmount || 0),
            b.pricing?.couponCode || null,
            toDecimalString(b.pricing?.couponDiscount || 0),
            b.pricing?.couponAllocation || null,
            toSafeInt(b.pricing?.pricingVersion, 1),
            b.rescheduledFrom ? JSON.stringify(b.rescheduledFrom) : null,
            toSafeInt(b.nearbyProviderCount, 0),
            b.serviceOtp || null,
            b.serviceOtpHash || null,
            toSafeDate(b.providerArrivedAt),
            toSafeDate(b.serviceStartedAt),
            toSafeDate(b.serviceCompletedAt),
            b.policySnapshot ? JSON.stringify(b.policySnapshot) : null,
            String(b.paymentStatus || 'PENDING'),
            b.gatewayOrderId || null,
            b.gatewayPaymentId || null,
            toSafeDate(b.paidAt),
            enumOrDefault(b.status, BOOKING_STATUSES, 'PENDING'),
            Boolean(b.hasReview),
            mongoIdToUuid('reviews', b.reviewId),
            mongoIdToUuid('bookings', b.rebookedFromBookingId),
            toSafeDate(b.rejectedAt),
            b.rejectionReason || null,
            mongoIdToUuid('users', b.rejectedBy),
            b.cancellationReason || null,
            toSafeDate(b.cancelledAt),
            mongoIdToUuid('users', b.cancelledBy),
            b.cancelledByRole ? enumOrDefault(b.cancelledByRole, ['CUSTOMER', 'PROVIDER', 'ADMIN'] as const, 'CUSTOMER') : null,
            toSafeDate(b.pushNotificationDispatchedAt),
            b.notes || null,
            toSafeDate(b.createdAt) || new Date(),
            toSafeDate(b.updatedAt) || new Date(),
          ]
        );

        await pools.booking.query(`DELETE FROM booking_items WHERE booking_id = $1`, [id]);
        for (let idx = 0; idx < (b.items || []).length; idx++) {
          const item = b.items[idx];
          await pools.booking.query(
            `INSERT INTO booking_items (id, booking_id, service_id, name, service_name, price, original_price, discount_percent, test_category)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [
              deterministicUuid(`bk_item:${b._id}:${idx}`),
              id,
              mongoIdToUuid('services', item.serviceId)!,
              String(item.name || item.serviceName || 'Item'),
              item.serviceName || null,
              toDecimalString(item.price || 0),
              item.originalPrice != null ? toDecimalString(item.originalPrice) : null,
              toDecimalString(item.discountPercent || 0),
              item.testCategory || null,
            ]
          );
        }

        await pools.booking.query(`DELETE FROM booking_provider_responses WHERE booking_id = $1`, [id]);
        for (let idx = 0; idx < (b.providerResponses || []).length; idx++) {
          const pr = b.providerResponses[idx];
          await pools.booking.query(
            `INSERT INTO booking_provider_responses (id, booking_id, provider_id, status, responded_at, distance, rejection_reason)
             VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [
              deterministicUuid(`bk_resp:${b._id}:${idx}`),
              id,
              mongoIdToUuid('users', pr.providerId)!,
              enumOrDefault(pr.status, ['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED'] as const, 'PENDING'),
              toSafeDate(pr.respondedAt),
              toSafeFloat(pr.distance),
              pr.rejectionReason || null,
            ]
          );
        }

        await pools.booking.query(`DELETE FROM booking_status_history WHERE booking_id = $1`, [id]);
        for (let idx = 0; idx < (b.statusHistory || []).length; idx++) {
          const sh = b.statusHistory[idx];
          await pools.booking.query(
            `INSERT INTO booking_status_history (id, booking_id, status, changed_by, timestamp, notes)
             VALUES ($1,$2,$3,$4,$5,$6)`,
            [
              deterministicUuid(`bk_sh:${b._id}:${idx}`),
              id,
              enumOrDefault(sh.status, BOOKING_STATUSES, 'PENDING'),
              mongoIdToUuid('users', sh.changedBy || b.customerId)!,
              toSafeDate(sh.timestamp) || toSafeDate(b.createdAt) || new Date(),
              sh.notes || null,
            ]
          );
        }

        await pools.booking.query(`DELETE FROM booking_assignment_history WHERE booking_id = $1`, [id]);
        for (let idx = 0; idx < (b.assignmentHistory || []).length; idx++) {
          const ah = b.assignmentHistory[idx];
          await pools.booking.query(
            `INSERT INTO booking_assignment_history (id, booking_id, employee_id, employee_code, employee_name, action, actor_user_id, reason, timestamp)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [
              deterministicUuid(`bk_ah:${b._id}:${idx}`),
              id,
              mongoIdToUuid('diagnosticemployees', ah.employeeId),
              ah.employeeCode || null,
              ah.employeeName || null,
              enumOrDefault(ah.action, ['ASSIGNED', 'REASSIGNED', 'ACCEPTED', 'REJECTED', 'COMPLETED'] as const, 'ASSIGNED'),
              mongoIdToUuid('users', ah.actorUserId),
              ah.reason || null,
              toSafeDate(ah.timestamp) || new Date(),
            ]
          );
        }

        if (b.liveTracking) {
          const lt = b.liveTracking;
          await pools.booking.query(
            `INSERT INTO booking_live_tracking (booking_id, provider_latitude, provider_longitude, provider_accuracy, provider_heading, provider_speed, provider_updated_at, customer_latitude, customer_longitude, customer_accuracy, customer_updated_at, distance_meters, distance_formatted, is_sharing_active, last_active_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
             ON CONFLICT (booking_id) DO UPDATE SET provider_latitude = EXCLUDED.provider_latitude, provider_longitude = EXCLUDED.provider_longitude, is_sharing_active = EXCLUDED.is_sharing_active`,
            [
              id,
              toSafeFloat(lt.providerLocation?.latitude),
              toSafeFloat(lt.providerLocation?.longitude),
              toSafeFloat(lt.providerLocation?.accuracy),
              toSafeFloat(lt.providerLocation?.heading),
              toSafeFloat(lt.providerLocation?.speed),
              toSafeDate(lt.providerLocation?.updatedAt),
              toSafeFloat(lt.customerLocation?.latitude),
              toSafeFloat(lt.customerLocation?.longitude),
              toSafeFloat(lt.customerLocation?.accuracy),
              toSafeDate(lt.customerLocation?.updatedAt),
              toSafeFloat(lt.distanceMeters),
              lt.distanceFormatted || null,
              Boolean(lt.isSharingActive),
              toSafeDate(lt.lastActiveAt),
            ]
          );
        }
      }
      return sortedBookings.length;
    })
  ).count;

  // 3. diagnosticreports -> db_media.diagnostic_reports + report_correction_history
  counts.diagnosticreports = (
    await runWithCheckpoint(checkpoint, 'diagnosticreports', resume, async () => {
      const docs = await db.collection('diagnosticreports').find().toArray();
      const repBucket = process.env.S3_BUCKET_REPORTS || 'vitlojas-reports';
      for (const r of docs) {
        const id = mongoIdToUuid('diagnosticreports', r._id)!;
        const resolvedLab = resolveCanonicalLabIds(r.labId, labByProfileId, labByUserId);
        const legacyPath = String(r.filePath || '');
        const baseName = legacyPath ? path.basename(legacyPath) : `${r._id.toString()}.pdf`;
        const matched = fileChecksumsByBasename.get(baseName);

        await pools.media.query(
          `INSERT INTO diagnostic_reports (id, legacy_mongo_id, booking_id, customer_id, lab_id, lab_owner_user_id, service_id, test_name, file_name, s3_bucket, s3_key, sha256_checksum, legacy_file_path, file_type, file_size, uploaded_by_user_id, version, status, notes, previous_report_id, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET status = EXCLUDED.status, s3_bucket = EXCLUDED.s3_bucket, s3_key = EXCLUDED.s3_key, sha256_checksum = COALESCE(EXCLUDED.sha256_checksum, diagnostic_reports.sha256_checksum), updated_at = EXCLUDED.updated_at`,
          [
            id,
            r._id.toString(),
            mongoIdToUuid('bookings', r.bookingId)!,
            mongoIdToUuid('users', r.customerId)!,
            resolvedLab.labId!,
            resolvedLab.labOwnerUserId,
            mongoIdToUuid('services', r.serviceId),
            String(r.testName || 'Diagnostic Report'),
            String(r.fileName || baseName),
            matched?.bucket || repBucket,
            matched?.s3Key || `legacy/reports/${baseName}`,
            matched?.sha256 || null,
            legacyPath || null,
            String(r.fileType || 'application/pdf'),
            toSafeInt(r.fileSize, 0),
            mongoIdToUuid('users', r.uploadedBy || r.customerId)!,
            toSafeInt(r.version, 1),
            enumOrDefault(r.status, ['ACTIVE', 'SUPERSEDED', 'ARCHIVED'] as const, 'ACTIVE'),
            r.notes || null,
            mongoIdToUuid('diagnosticreports', r.previousReportId),
            toSafeDate(r.createdAt) || new Date(),
            toSafeDate(r.updatedAt) || new Date(),
          ]
        );

        await pools.media.query(`DELETE FROM report_correction_history WHERE report_id = $1`, [id]);
        for (let idx = 0; idx < (r.correctionHistory || []).length; idx++) {
          const ch = r.correctionHistory[idx];
          await pools.media.query(
            `INSERT INTO report_correction_history (id, report_id, superseded_at, superseded_by_id, reason, previous_s3_key, previous_file_name)
             VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [
              deterministicUuid(`rep_corr:${r._id}:${idx}`),
              id,
              toSafeDate(ch.supersededAt) || new Date(),
              mongoIdToUuid('users', ch.supersededBy || r.uploadedBy || r.customerId)!,
              String(ch.reason || ''),
              String(ch.previousFilePath || ''),
              String(ch.previousFileName || ''),
            ]
          );
        }
      }
      return docs.length;
    })
  ).count;

  // 4. payments -> db_payment.payments
  const paymentPaidAtById = new Map<string, Date>();
  counts.payments = (
    await runWithCheckpoint(checkpoint, 'payments', resume, async () => {
      const docs = await db.collection('payments').find().toArray();
      for (const p of docs) {
        const id = mongoIdToUuid('payments', p._id)!;
        const paidAt = toSafeDate(p.paidAt);
        if (paidAt) paymentPaidAtById.set(id, paidAt);
        const pb = p.pricingBreakdown || {};
        await pools.payment.query(
          `INSERT INTO payments (id, legacy_mongo_id, booking_id, customer_id, provider_id, clinic_id, lab_id, gateway_order_id, gateway_payment_id, gateway_signature, amount, currency, status, payment_method, payment_source, paid_at, failure_reason, base_fee, home_collection_fee, platform_fee, platform_commission, provider_amount, commission_type, commission_rate, commission_fixed_amount, tax_amount, discount_fee, total_amount, raw_webhook_events, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET status = EXCLUDED.status, paid_at = EXCLUDED.paid_at, amount = EXCLUDED.amount, total_amount = EXCLUDED.total_amount, updated_at = EXCLUDED.updated_at`,
          [
            id,
            p._id.toString(),
            mongoIdToUuid('bookings', p.bookingId)!,
            mongoIdToUuid('users', p.customerId)!,
            mongoIdToUuid('users', p.providerId),
            mongoIdToUuid('clinicprofiles', p.clinicId),
            p.labId ? resolveCanonicalLabIds(p.labId, labByProfileId, labByUserId).labId : null,
            p.gatewayOrderId || null,
            p.gatewayPaymentId || null,
            p.gatewaySignature || null,
            toDecimalString(p.amount || 0),
            String(p.currency || 'INR'),
            enumOrDefault(p.status, ['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'CANCELLED'] as const, 'PENDING'),
            enumOrDefault(p.paymentMethod, ['RAZORPAY', 'CREDIT_CARD', 'DEBIT_CARD', 'NET_BANKING', 'UPI', 'WALLET', 'CASH', 'CASH_OFFLINE', 'BANK_TRANSFER'] as const, 'RAZORPAY'),
            enumOrDefault(p.paymentSource, ['ONLINE', 'MANUAL'] as const, 'ONLINE'),
            paidAt,
            p.failureReason || null,
            toDecimalString(pb.baseFee || 0),
            toDecimalString(pb.homeCollectionFee || 0),
            toDecimalString(pb.platformFee || 0),
            toDecimalString(pb.platformCommission ?? pb.platformFee ?? 0),
            toDecimalString(pb.providerAmount || 0),
            String(pb.commissionType || 'PERCENTAGE'),
            toDecimalString(pb.commissionRate || 0),
            toDecimalString(pb.commissionFixedAmount || 0),
            toDecimalString(pb.taxAmount || 0),
            toDecimalString(pb.discountFee || 0),
            toDecimalString(pb.totalAmount ?? p.amount ?? 0),
            JSON.stringify(p.rawWebhookEvents || []),
            toSafeDate(p.createdAt) || new Date(),
            toSafeDate(p.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 5. refunds -> db_payment.refunds
  counts.refunds = (
    await runWithCheckpoint(checkpoint, 'refunds', resume, async () => {
      const docs = await db.collection('refunds').find().toArray();
      for (const rf of docs) {
        const id = mongoIdToUuid('refunds', rf._id)!;
        await pools.payment.query(
          `INSERT INTO refunds (id, legacy_mongo_id, refund_id, booking_id, payment_id, customer_id, amount, currency, status, reason, initiated_by, initiated_by_user_id, gateway_refund_id, failure_reason, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET status = EXCLUDED.status, amount = EXCLUDED.amount, updated_at = EXCLUDED.updated_at`,
          [
            id,
            rf._id.toString(),
            String(rf.refundId || `RFD-${rf._id.toString().slice(-6).toUpperCase()}`),
            mongoIdToUuid('bookings', rf.bookingId)!,
            mongoIdToUuid('payments', rf.paymentId)!,
            mongoIdToUuid('users', rf.customerId)!,
            toDecimalString(rf.amount || 0),
            String(rf.currency || 'INR'),
            enumOrDefault(rf.status, ['PENDING', 'PROCESSED', 'FAILED'] as const, 'PENDING'),
            String(rf.reason || ''),
            enumOrDefault(rf.initiatedBy, ['CUSTOMER', 'PROVIDER', 'CLINIC', 'LAB', 'ADMIN'] as const, 'CUSTOMER'),
            mongoIdToUuid('users', rf.initiatedByUserId || rf.customerId)!,
            rf.gatewayRefundId || null,
            rf.failureReason || null,
            toSafeDate(rf.createdAt) || new Date(),
            toSafeDate(rf.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 6. settlements -> db_payment.settlements (preserving cashRecordedAt & payment.paidAt + 24h deadline)
  counts.settlements = (
    await runWithCheckpoint(checkpoint, 'settlements', resume, async () => {
      const docs = await db.collection('settlements').find().toArray();
      const [colMetaRes, existingPayRes] = await Promise.all([
        pools.payment.query(
          `SELECT is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'settlements' AND column_name = 'payment_id'`
        ),
        pools.payment.query(`SELECT id FROM payments`),
      ]);
      const paymentIdNullable = String(colMetaRes?.rows?.[0]?.is_nullable || '').toUpperCase() === 'YES';
      const validPaymentIds = new Set<string>(
        Array.isArray(existingPayRes?.rows) ? existingPayRes.rows.map((r: any) => String(r.id)) : []
      );
      for (const existingPayId of paymentPaidAtById.keys()) {
        validPaymentIds.add(existingPayId);
      }

      for (const st of docs) {
        const id = mongoIdToUuid('settlements', st._id)!;
        const payLink = resolveSettlementPaymentLink({
          rawPaymentId: st.paymentId,
          validPaymentIds,
          paymentIdNullable,
          paymentPaidAtById,
        });
        if (payLink.nulledOrphanPayment) {
          console.warn(
            `[WARN][Wave3][settlements] Missing payment record in db_payment.payments; setting nullable payment_id=NULL (mongoId=${st._id.toString()}, settlementId=${st.settlementId || ''}, missingPaymentId=${payLink.missingPaymentMongoId})`
          );
        }
        const payId = payLink.paymentId;
        const payPaidAt = payLink.payPaidAt;
        const pm = enumOrDefault(
          st.paymentMethod,
          ['RAZORPAY', 'CREDIT_CARD', 'DEBIT_CARD', 'NET_BANKING', 'UPI', 'WALLET', 'CASH', 'CASH_OFFLINE', 'BANK_TRANSFER'] as const,
          'RAZORPAY'
        );
        const cashRecordedAt = toSafeDate(st.cashRecordedAt) || (pm === 'CASH' || pm === 'CASH_OFFLINE' ? payPaidAt : null);
        const paymentDeadline =
          toSafeDate(st.paymentDeadline) || (cashRecordedAt ? new Date(cashRecordedAt.getTime() + 24 * 3600_000) : null);

        await pools.payment.query(
          `INSERT INTO settlements (id, legacy_mongo_id, settlement_id, booking_id, payment_id, entity_role, entity_user_id, gross_amount, platform_fee, platform_commission, tax_amount, net_earning, provider_amount, commission_type, commission_rate, commission_fixed_amount, category_name, category_slug, booking_plan, per_visit_amount, per_visit_commission, per_visit_provider_earning, payment_method, cash_collected_by_provider, platform_payable_amount, platform_settlement_status, cash_recorded_at, payment_deadline, platform_payment_txn_id, paid_to_platform_at, verified_by_admin_id, verified_at, platform_order_id, platform_order_amount, platform_order_currency, status, settled_at, settlement_reference, notes, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET payment_id = EXCLUDED.payment_id, status = EXCLUDED.status, platform_settlement_status = EXCLUDED.platform_settlement_status, net_earning = EXCLUDED.net_earning, platform_payable_amount = EXCLUDED.platform_payable_amount, payment_deadline = EXCLUDED.payment_deadline, updated_at = EXCLUDED.updated_at`,
          [
            id,
            st._id.toString(),
            String(st.settlementId || `STL-${st._id.toString().slice(-6).toUpperCase()}`),
            mongoIdToUuid('bookings', st.bookingId)!,
            payId,
            enumOrDefault(st.entityRole, ['PROVIDER', 'CLINIC', 'LAB'] as const, 'PROVIDER'),
            mongoIdToUuid('users', st.entityUserId)!,
            toDecimalString(st.grossAmount || 0),
            toDecimalString(st.platformFee || 0),
            toDecimalString(st.platformCommission ?? st.platformFee ?? 0),
            toDecimalString(st.taxAmount || 0),
            toDecimalString(st.netEarning || 0),
            toDecimalString(st.providerAmount ?? st.netEarning ?? 0),
            String(st.commissionType || 'PERCENTAGE'),
            toDecimalString(st.commissionRate || 0),
            toDecimalString(st.commissionFixedAmount || 0),
            st.categoryName || null,
            st.categorySlug || null,
            enumOrDefault(st.bookingPlan, ['SINGLE', 'WEEKLY', 'MONTHLY'] as const, 'SINGLE'),
            st.perVisitAmount != null ? toDecimalString(st.perVisitAmount) : null,
            st.perVisitCommission != null ? toDecimalString(st.perVisitCommission) : null,
            st.perVisitProviderEarning != null ? toDecimalString(st.perVisitProviderEarning) : null,
            pm,
            toDecimalString(st.cashCollectedByProvider || 0),
            toDecimalString(st.platformPayableAmount || 0),
            enumOrDefault(st.platformSettlementStatus, ['DUE', 'OVERDUE', 'SUBMITTED', 'VERIFIED', 'PAID', 'DISPUTED', 'NOT_APPLICABLE'] as const, 'NOT_APPLICABLE'),
            cashRecordedAt,
            paymentDeadline,
            st.platformPaymentTxnId || null,
            toSafeDate(st.paidToPlatformAt),
            mongoIdToUuid('users', st.verifiedByAdminId),
            toSafeDate(st.verifiedAt),
            st.platformOrderId || null,
            st.platformOrderAmount != null ? toDecimalString(st.platformOrderAmount) : null,
            String(st.platformOrderCurrency || 'INR'),
            enumOrDefault(st.status, ['PENDING', 'SETTLED'] as const, 'PENDING'),
            toSafeDate(st.settledAt),
            st.settlementReference || null,
            st.notes || null,
            toSafeDate(st.createdAt) || new Date(),
            toSafeDate(st.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 7. reviews -> db_booking.reviews
  counts.reviews = (
    await runWithCheckpoint(checkpoint, 'reviews', resume, async () => {
      const docs = await db.collection('reviews').find().toArray();
      for (const rv of docs) {
        const id = mongoIdToUuid('reviews', rv._id)!;
        await pools.booking.query(
          `INSERT INTO reviews (id, legacy_mongo_id, booking_id, customer_id, provider_id, service_id, service_category_id, rating, comment, customer_name, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, updated_at = EXCLUDED.updated_at`,
          [
            id,
            rv._id.toString(),
            mongoIdToUuid('bookings', rv.bookingId)!,
            mongoIdToUuid('users', rv.customerId)!,
            mongoIdToUuid('users', rv.providerId)!,
            mongoIdToUuid('services', rv.serviceId)!,
            mongoIdToUuid('servicecategories', rv.serviceCategoryId)!,
            toSafeInt(rv.rating, 5),
            rv.comment || null,
            String(rv.customerName || 'Patient'),
            toSafeDate(rv.createdAt) || new Date(),
            toSafeDate(rv.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 8. complaints -> db_compliance.complaints
  counts.complaints = (
    await runWithCheckpoint(checkpoint, 'complaints', resume, async () => {
      const docs = await db.collection('complaints').find().toArray();
      for (const c of docs) {
        const id = mongoIdToUuid('complaints', c._id)!;
        await pools.compliance.query(
          `INSERT INTO complaints (id, legacy_mongo_id, complaint_number, type, reporter_id, reporter_role, reporter_care_pulse_id, reported_user_id, reported_user_role, reported_user_care_pulse_id, booking_id, category, subject, description, attachments, status, priority, admin_notes, resolution_notes, assigned_admin_id, resolved_at, resolved_by_id, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET status = EXCLUDED.status, priority = EXCLUDED.priority, admin_notes = EXCLUDED.admin_notes, resolution_notes = EXCLUDED.resolution_notes, updated_at = EXCLUDED.updated_at`,
          [
            id,
            c._id.toString(),
            String(c.complaintNumber || `CP-${c._id.toString().slice(-6).toUpperCase()}`),
            enumOrDefault(c.type, ['PROVIDER_COMPLAINT', 'CUSTOMER_COMPLAINT', 'GENERAL_SUPPORT', 'SAFETY_EMERGENCY'] as const, 'GENERAL_SUPPORT'),
            mongoIdToUuid('users', c.reporterId)!,
            String(c.reporterRole || 'CUSTOMER'),
            c.reporterCarePulseId || null,
            mongoIdToUuid('users', c.reportedUserId),
            c.reportedUserRole || null,
            c.reportedUserCarePulseId || null,
            mongoIdToUuid('bookings', c.bookingId),
            String(c.category || 'GENERAL'),
            String(c.subject || ''),
            String(c.description || ''),
            toTextArray(c.attachments),
            enumOrDefault(c.status, ['OPEN', 'UNDER_REVIEW', 'INVESTIGATING', 'RESOLVED', 'REJECTED', 'CLOSED'] as const, 'OPEN'),
            enumOrDefault(c.priority, ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const, 'MEDIUM'),
            String(c.adminNotes || ''),
            String(c.resolutionNotes || ''),
            mongoIdToUuid('users', c.assignedAdminId),
            toSafeDate(c.resolvedAt),
            mongoIdToUuid('users', c.resolvedById),
            toSafeDate(c.createdAt) || new Date(),
            toSafeDate(c.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 9. supportchatsessions -> db_compliance.support_chat_sessions + support_chat_messages
  counts.supportchatsessions = (
    await runWithCheckpoint(checkpoint, 'supportchatsessions', resume, async () => {
      const docs = await db.collection('supportchatsessions').find().toArray();
      for (const s of docs) {
        const id = mongoIdToUuid('supportchatsessions', s._id)!;
        await pools.compliance.query(
          `INSERT INTO support_chat_sessions (id, legacy_mongo_id, user_id, user_role, title, last_message_at, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET last_message_at = EXCLUDED.last_message_at, updated_at = EXCLUDED.updated_at`,
          [
            id,
            s._id.toString(),
            mongoIdToUuid('users', s.userId)!,
            String(s.userRole || 'CUSTOMER'),
            String(s.title || 'Vitlojas Support Chat'),
            toSafeDate(s.lastMessageAt) || toSafeDate(s.updatedAt) || new Date(),
            toSafeDate(s.createdAt) || new Date(),
            toSafeDate(s.updatedAt) || new Date(),
          ]
        );

        await pools.compliance.query(`DELETE FROM support_chat_messages WHERE session_id = $1`, [id]);
        for (let idx = 0; idx < (s.messages || []).length; idx++) {
          const msg = s.messages[idx];
          await pools.compliance.query(
            `INSERT INTO support_chat_messages (id, session_id, sender, text, actions, created_at) VALUES ($1,$2,$3,$4,$5,$6)`,
            [
              deterministicUuid(`chat_msg:${s._id}:${idx}`),
              id,
              enumOrDefault(msg.sender, ['USER', 'BOT'] as const, 'USER'),
              String(msg.text || ''),
              JSON.stringify(msg.actions || []),
              toSafeDate(msg.createdAt) || toSafeDate(s.createdAt) || new Date(),
            ]
          );
        }
      }
      return docs.length;
    })
  ).count;

  // 10. adminbroadcasts -> db_notification.admin_broadcasts + admin_broadcast_recipients
  counts.adminbroadcasts = (
    await runWithCheckpoint(checkpoint, 'adminbroadcasts', resume, async () => {
      const docs = await db.collection('adminbroadcasts').find().toArray();
      for (const b of docs) {
        const id = mongoIdToUuid('adminbroadcasts', b._id)!;
        await pools.notification.query(
          `INSERT INTO admin_broadcasts (id, legacy_mongo_id, title, message, action_label, action_url, target_audience, selection_type, category_slug, category_name, recipient_count, successful_sends, failed_sends, delivery_status, channels_summary, created_by_admin_id, created_by_name, created_by_email, idempotency_key, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET delivery_status = EXCLUDED.delivery_status, successful_sends = EXCLUDED.successful_sends, failed_sends = EXCLUDED.failed_sends, updated_at = EXCLUDED.updated_at`,
          [
            id,
            b._id.toString(),
            String(b.title || ''),
            String(b.message || ''),
            b.actionLabel || null,
            b.actionUrl || null,
            enumOrDefault(b.targetAudience, ['PATIENTS', 'PROVIDERS'] as const, 'PATIENTS'),
            enumOrDefault(b.selectionType, ['ALL', 'CATEGORY', 'CUSTOM'] as const, 'ALL'),
            b.categorySlug || null,
            b.categoryName || null,
            toSafeInt(b.recipientCount, 0),
            toSafeInt(b.successfulSends, 0),
            toSafeInt(b.failedSends, 0),
            enumOrDefault(b.deliveryStatus, ['QUEUED', 'SENT', 'PARTIALLY_FAILED', 'FAILED'] as const, 'SENT'),
            JSON.stringify(b.channels || {}),
            mongoIdToUuid('users', b.createdBy?.adminId)!,
            String(b.createdBy?.name || 'Admin'),
            String(b.createdBy?.email || 'admin@vitlojas.com'),
            b.idempotencyKey || null,
            toSafeDate(b.createdAt) || new Date(),
            toSafeDate(b.updatedAt) || new Date(),
          ]
        );

        await pools.notification.query(`DELETE FROM admin_broadcast_recipients WHERE broadcast_id = $1`, [id]);
        for (let idx = 0; idx < (b.recipientsSummary || []).length; idx++) {
          const r = b.recipientsSummary[idx];
          await pools.notification.query(
            `INSERT INTO admin_broadcast_recipients (id, broadcast_id, user_id, name, care_pulse_id, role, status, error) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
              deterministicUuid(`bcast_rcpt:${b._id}:${idx}`),
              id,
              mongoIdToUuid('users', r.userId)!,
              String(r.name || 'User'),
              r.carePulseId || null,
              String(r.role || 'CUSTOMER'),
              String(r.status || 'DELIVERED'),
              r.error || null,
            ]
          );
        }
      }
      return docs.length;
    })
  ).count;

  // 11. notifications -> db_notification.notifications (preserve all records; surface orphan refs as warnings)
  counts.notifications = (
    await runWithCheckpoint(checkpoint, 'notifications', resume, async () => {
      const [docs, validUsers, validBookings] = await Promise.all([
        db.collection('notifications').find().toArray(),
        db.collection('users').find({}, { projection: { _id: 1 } }).toArray(),
        db.collection('bookings').find({}, { projection: { _id: 1 } }).toArray(),
      ]);
      const validUserIds = new Set(validUsers.map((u) => u._id.toString()));
      const validBookingIds = new Set(validBookings.map((b) => b._id.toString()));

      for (const n of docs) {
        const uid = n.userId ? n.userId.toString() : null;
        const bid = n.bookingId ? n.bookingId.toString() : null;
        const missingUserId = uid && !validUserIds.has(uid) ? uid : null;
        const missingBookingId = bid && !validBookingIds.has(bid) ? bid : null;
        if (missingUserId || missingBookingId) {
          const warn: NotificationOrphanWarning = {
            mongoId: n._id.toString(),
            type: String(n.type || 'SYSTEM_ALERT'),
            missingUserId,
            missingBookingId,
          };
          notificationOrphanWarnings.push(warn);
          console.warn(
            `[WARN][Wave3][notifications] Preserving record with orphan reference (mongoId=${warn.mongoId}, type=${warn.type}, missingUserId=${missingUserId || 'none'}, missingBookingId=${missingBookingId || 'none'})`
          );
        }

        const id = mongoIdToUuid('notifications', n._id)!;
        await pools.notification.query(
          `INSERT INTO notifications (id, legacy_mongo_id, user_id, title, message, type, booking_id, action_label, action_url, broadcast_id, read, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET read = EXCLUDED.read, updated_at = EXCLUDED.updated_at`,
          [
            id,
            n._id.toString(),
            mongoIdToUuid('users', n.userId)!,
            String(n.title || 'Vitlojas Notification'),
            String(n.message || ''),
            String(n.type || 'SYSTEM_ALERT'),
            mongoIdToUuid('bookings', n.bookingId),
            n.actionLabel || null,
            n.actionUrl || null,
            mongoIdToUuid('adminbroadcasts', n.broadcastId),
            Boolean(n.read),
            toSafeDate(n.createdAt) || new Date(),
            toSafeDate(n.updatedAt) || new Date(),
          ]
        );
      }
      if (notificationOrphanWarnings.length > 0) {
        console.warn(
          `[WARN][Wave3][notifications] Total preserved notifications with orphan user/booking references: ${notificationOrphanWarnings.length} of ${docs.length}`
        );
      }
      return docs.length;
    })
  ).count;

  // 12. devicetokens -> db_notification.device_tokens
  counts.devicetokens = (
    await runWithCheckpoint(checkpoint, 'devicetokens', resume, async () => {
      const docs = await db.collection('devicetokens').find().toArray();
      for (const dt of docs) {
        const id = mongoIdToUuid('devicetokens', dt._id)!;
        const platform = String(dt.platform || 'android').toLowerCase();
        const safePlatform = ['android', 'ios', 'web'].includes(platform) ? platform : 'android';
        await pools.notification.query(
          `INSERT INTO device_tokens (id, legacy_mongo_id, user_id, role, token, token_type, platform, device_name, app_version, is_active, last_used_at, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
           ON CONFLICT (token) DO UPDATE SET is_active = EXCLUDED.is_active, last_used_at = EXCLUDED.last_used_at, updated_at = EXCLUDED.updated_at`,
          [
            id,
            dt._id.toString(),
            mongoIdToUuid('users', dt.userId)!,
            enumOrDefault(dt.role, ['CUSTOMER', 'PROVIDER', 'CLINIC', 'LAB', 'LAB_EMPLOYEE', 'ADMIN'] as const, 'CUSTOMER'),
            String(dt.token || ''),
            enumOrDefault(dt.tokenType, ['FCM', 'EXPO'] as const, 'EXPO'),
            safePlatform,
            String(dt.deviceName || 'Mobile Device'),
            String(dt.appVersion || '1.0.0'),
            dt.isActive !== false,
            toSafeDate(dt.lastUsedAt) || new Date(),
            toSafeDate(dt.createdAt) || new Date(),
            toSafeDate(dt.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 13. policyacceptances -> db_compliance.policy_acceptances (quarantine orphan policyId refs safely)
  counts.policyacceptances = (
    await runWithCheckpoint(checkpoint, 'policyacceptances', resume, async () => {
      const [docs, mongoPolicies, pgPoliciesRes] = await Promise.all([
        db.collection('policyacceptances').find().toArray(),
        db.collection('policies').find({}, { projection: { _id: 1 } }).toArray(),
        pools.compliance.query(`SELECT legacy_mongo_id FROM policies WHERE legacy_mongo_id IS NOT NULL`),
      ]);
      const validPolicyIds = new Set<string>(mongoPolicies.map((p) => p._id.toString()));
      if (Array.isArray(pgPoliciesRes?.rows) && pgPoliciesRes.rows.length > 0) {
        const pgPolicyIds = new Set<string>(pgPoliciesRes.rows.map((r: any) => String(r.legacy_mongo_id)));
        for (const key of Array.from(validPolicyIds)) {
          if (!pgPolicyIds.has(key)) validPolicyIds.delete(key);
        }
      }

      const { valid, quarantined } = partitionPolicyAcceptances(docs, validPolicyIds);
      for (const q of quarantined) {
        quarantinedPolicyAcceptances.push(q);
        console.warn(
          `[QUARANTINE][Wave3][policyacceptances] Skipped mongoId=${q.mongoId} reason=${q.reason} details=${JSON.stringify(q.details)}`
        );
      }
      if (quarantined.length > 0) {
        console.warn(
          `[QUARANTINE][Wave3][policyacceptances] Quarantined ${quarantined.length} orphan record(s); importing ${valid.length} valid record(s). Skipped IDs: ${quarantined.map((q) => q.mongoId).join(', ')}`
        );
      }

      for (const pa of valid) {
        const id = mongoIdToUuid('policyacceptances', pa._id)!;
        await pools.compliance.query(
          `INSERT INTO policy_acceptances (id, legacy_mongo_id, user_id, role, audience, policy_id, policy_slug, policy_version, status, effective_date, accepted_at, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
           ON CONFLICT (legacy_mongo_id) DO NOTHING`,
          [
            id,
            pa._id.toString(),
            mongoIdToUuid('users', pa.userId)!,
            String(pa.role || 'CUSTOMER'),
            enumOrDefault(pa.audience, ['PATIENT', 'CUSTOMER', 'PROVIDER', 'LAB', 'ALL'] as const, 'PATIENT'),
            mongoIdToUuid('policies', pa.policyId)!,
            String(pa.policySlug || ''),
            String(pa.policyVersion || '1.0'),
            String(pa.status || 'ACCEPTED'),
            toSafeDate(pa.effectiveDate) || new Date(),
            toSafeDate(pa.acceptedAt) || new Date(),
            toSafeDate(pa.createdAt) || new Date(),
            toSafeDate(pa.updatedAt) || new Date(),
          ]
        );
      }
      return valid.length;
    })
  ).count;

  return counts;
}
