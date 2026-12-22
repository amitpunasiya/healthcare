import { Db } from 'mongodb';
import { v5 as uuidv5 } from 'uuid';
import { VITLOJAS_MIGRATION_NAMESPACE } from '../lib/idMapper';
import { EtlCheckpointStore, runWithCheckpoint } from '../lib/etlCheckpoint';
import {
  DomainPgPools,
  enumOrDefault,
  mongoIdToUuid,
  toDecimalString,
  toSafeDate,
  toSafeInt,
  toTextArray,
  toUuidArray,
} from '../lib/pgPools';

function deterministicUuid(key: string): string {
  return uuidv5(`vitlojas:child:${key}`, VITLOJAS_MIGRATION_NAMESPACE);
}

export async function runWave1CatalogAndAuth(
  db: Db,
  pools: DomainPgPools,
  checkpoint: EtlCheckpointStore,
  resume: boolean
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};

  // 1. servicecategories -> db_catalog.service_categories
  counts.servicecategories = (
    await runWithCheckpoint(checkpoint, 'servicecategories', resume, async () => {
      const docs = await db.collection('servicecategories').find().toArray();
      for (const c of docs) {
        const id = mongoIdToUuid('servicecategories', c._id)!;
        await pools.catalog.query(
          `INSERT INTO service_categories (id, legacy_mongo_id, name, slug, description, icon_name, is_active, display_order, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, icon_name = EXCLUDED.icon_name, is_active = EXCLUDED.is_active, display_order = EXCLUDED.display_order, updated_at = EXCLUDED.updated_at`,
          [
            id,
            c._id.toString(),
            String(c.name || 'Service Category'),
            String(c.slug || c._id.toString()),
            String(c.description || ''),
            String(c.iconName || 'Activity'),
            c.isActive !== false,
            toSafeInt(c.displayOrder, 0),
            toSafeDate(c.createdAt) || new Date(),
            toSafeDate(c.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 2. services -> db_catalog.services + service_plan_pricing
  counts.services = (
    await runWithCheckpoint(checkpoint, 'services', resume, async () => {
      const docs = await db.collection('services').find().toArray();
      for (const s of docs) {
        const id = mongoIdToUuid('services', s._id)!;
        const categoryId = mongoIdToUuid('servicecategories', s.categoryId)!;
        const modes = toTextArray(s.serviceModesSupported)
          .map((m) => (m.toUpperCase() === 'HOME_SAMPLE_COLLECTION' ? 'HOME_VISIT' : m.toUpperCase()))
          .filter((m) => ['HOME_VISIT', 'CLINIC_VISIT', 'LAB_VISIT'].includes(m));
        const engagements = toTextArray(s.engagementTypesSupported)
          .map((e) => (e.toUpperCase() === 'ON_DEMAND' ? 'ONE_TIME' : e.toUpperCase() === 'PACKAGE' || e.toUpperCase() === 'MONTHLY' ? 'REGULAR_RECURRING' : e.toUpperCase()))
          .filter((e) => ['ONE_TIME', 'REGULAR_RECURRING'].includes(e));

        await pools.catalog.query(
          `INSERT INTO services (id, legacy_mongo_id, category_id, name, description, base_price, original_price, discount_percent, test_category, visit_charge_type, visit_charge_amount, duration_minutes, service_modes_supported, engagement_types_supported, prep_instructions, sample_collection_info, is_active, commission_type, commission_value, platform_commission, provider_payout, pricing_effective_date, pricing_version, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::"ServiceMode"[],$14::"EngagementType"[],$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, base_price = EXCLUDED.base_price, is_active = EXCLUDED.is_active, commission_type = EXCLUDED.commission_type, commission_value = EXCLUDED.commission_value, platform_commission = EXCLUDED.platform_commission, provider_payout = EXCLUDED.provider_payout, updated_at = EXCLUDED.updated_at`,
          [
            id,
            s._id.toString(),
            categoryId,
            String(s.name || 'Healthcare Service'),
            String(s.description || ''),
            toDecimalString(s.basePrice),
            s.originalPrice != null ? toDecimalString(s.originalPrice) : null,
            toDecimalString(s.discountPercent || 0),
            s.testCategory ? String(s.testCategory) : null,
            enumOrDefault(s.visitChargeType, ['FREE', 'PAID'] as const, 'FREE'),
            toDecimalString(s.visitChargeAmount || 0),
            toSafeInt(s.durationMinutes, 45),
            modes.length > 0 ? modes : ['HOME_VISIT'],
            engagements.length > 0 ? engagements : ['ONE_TIME'],
            s.prepInstructions ? String(s.prepInstructions) : null,
            s.sampleCollectionInfo ? String(s.sampleCollectionInfo) : null,
            s.isActive !== false,
            enumOrDefault(s.commissionType, ['PERCENTAGE', 'FIXED', 'MANUAL_COMMISSION', 'MANUAL_PROVIDER', 'INDEPENDENT'] as const, 'PERCENTAGE'),
            s.commissionValue != null ? toDecimalString(s.commissionValue) : null,
            s.platformCommission != null ? toDecimalString(s.platformCommission) : null,
            s.providerPayout != null ? toDecimalString(s.providerPayout) : null,
            toSafeDate(s.pricingEffectiveDate) || toSafeDate(s.createdAt) || new Date(),
            toSafeInt(s.pricingVersion, 1),
            toSafeDate(s.createdAt) || new Date(),
            toSafeDate(s.updatedAt) || new Date(),
          ]
        );

        await pools.catalog.query(`DELETE FROM service_plan_pricing WHERE service_id = $1`, [id]);
        const planPricing = s.planPricing || {};
        for (const planKey of ['SINGLE', 'WEEKLY', 'MONTHLY'] as const) {
          const detail = planPricing[planKey];
          if (!detail || detail.customerPrice == null) continue;
          await pools.catalog.query(
            `INSERT INTO service_plan_pricing (id, service_id, plan, customer_price, platform_commission, provider_payout, discount_percent, is_active)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
              deterministicUuid(`service_plan_pricing:${s._id}:${planKey}`),
              id,
              planKey,
              toDecimalString(detail.customerPrice),
              toDecimalString(detail.platformCommission || 0),
              toDecimalString(detail.providerPayout || 0),
              toDecimalString(detail.discountPercent || 0),
              detail.isActive !== false,
            ]
          );
        }
      }
      return docs.length;
    })
  ).count;

  // 3. globalpricingrules -> db_catalog.global_pricing_rules
  counts.globalpricingrules = (
    await runWithCheckpoint(checkpoint, 'globalpricingrules', resume, async () => {
      const docs = await db.collection('globalpricingrules').find().toArray();
      for (const r of docs) {
        const id = mongoIdToUuid('globalpricingrules', r._id)!;
        await pools.catalog.query(
          `INSERT INTO global_pricing_rules (id, legacy_mongo_id, rule_name, default_commission_type, default_commission_value, free_visiting_threshold, default_visit_charge, weekly_discount_pct, monthly_discount_pct, is_active, version, updated_by_user_id, notes, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET free_visiting_threshold = EXCLUDED.free_visiting_threshold, default_visit_charge = EXCLUDED.default_visit_charge, is_active = EXCLUDED.is_active, version = EXCLUDED.version, updated_at = EXCLUDED.updated_at`,
          [
            id,
            r._id.toString(),
            String(r.ruleName || 'GLOBAL_DEFAULT'),
            enumOrDefault(r.defaultCommissionType, ['PERCENTAGE', 'FIXED'] as const, 'PERCENTAGE'),
            toDecimalString(r.defaultCommissionValue ?? 20),
            toDecimalString(r.freeVisitingThreshold ?? 350),
            toDecimalString(r.defaultVisitCharge ?? 30),
            toDecimalString(r.packageDiscounts?.WEEKLY ?? 10),
            toDecimalString(r.packageDiscounts?.MONTHLY ?? 20),
            r.isActive !== false,
            toSafeInt(r.version, 1),
            mongoIdToUuid('users', r.updatedBy),
            r.notes ? String(r.notes) : null,
            toSafeDate(r.createdAt) || new Date(),
            toSafeDate(r.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 4. categorypricingconfigs -> db_catalog.category_pricing_configs + category_pricing_plan_defaults
  counts.categorypricingconfigs = (
    await runWithCheckpoint(checkpoint, 'categorypricingconfigs', resume, async () => {
      const docs = await db.collection('categorypricingconfigs').find().toArray();
      for (const cfg of docs) {
        const id = mongoIdToUuid('categorypricingconfigs', cfg._id)!;
        await pools.catalog.query(
          `INSERT INTO category_pricing_configs (id, legacy_mongo_id, category_id, category_slug, default_commission_type, default_commission_value, default_platform_commission, default_provider_payout_share, updated_by_user_id, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET default_commission_type = EXCLUDED.default_commission_type, default_commission_value = EXCLUDED.default_commission_value, updated_at = EXCLUDED.updated_at`,
          [
            id,
            cfg._id.toString(),
            mongoIdToUuid('servicecategories', cfg.categoryId)!,
            String(cfg.categorySlug || ''),
            enumOrDefault(cfg.defaultCommissionType, ['PERCENTAGE', 'FIXED', 'MANUAL_COMMISSION', 'MANUAL_PROVIDER', 'INDEPENDENT'] as const, 'PERCENTAGE'),
            toDecimalString(cfg.defaultCommissionValue ?? 20),
            cfg.defaultPlatformCommission != null ? toDecimalString(cfg.defaultPlatformCommission) : null,
            cfg.defaultProviderPayoutShare != null ? toDecimalString(cfg.defaultProviderPayoutShare) : null,
            mongoIdToUuid('users', cfg.updatedBy),
            toSafeDate(cfg.createdAt) || new Date(),
            toSafeDate(cfg.updatedAt) || new Date(),
          ]
        );

        await pools.catalog.query(`DELETE FROM category_pricing_plan_defaults WHERE category_pricing_config_id = $1`, [id]);
        const plans = cfg.plans || {};
        for (const planKey of ['SINGLE', 'WEEKLY', 'MONTHLY'] as const) {
          const p = plans[planKey];
          if (!p) continue;
          await pools.catalog.query(
            `INSERT INTO category_pricing_plan_defaults (id, category_pricing_config_id, plan, customer_price, platform_commission, provider_payout, commission_type, commission_value, discount_percent, is_active)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
            [
              deterministicUuid(`cat_plan_default:${cfg._id}:${planKey}`),
              id,
              planKey,
              p.customerPrice != null ? toDecimalString(p.customerPrice) : null,
              p.platformCommission != null ? toDecimalString(p.platformCommission) : null,
              p.providerPayout != null ? toDecimalString(p.providerPayout) : null,
              enumOrDefault(p.commissionType, ['PERCENTAGE', 'FIXED', 'MANUAL_COMMISSION', 'MANUAL_PROVIDER', 'INDEPENDENT'] as const, 'PERCENTAGE'),
              p.commissionValue != null ? toDecimalString(p.commissionValue) : null,
              toDecimalString(p.discountPercent || 0),
              p.isActive !== false,
            ]
          );
        }
      }
      return docs.length;
    })
  ).count;

  // 5. pricingauditlogs -> db_catalog.pricing_audit_logs
  counts.pricingauditlogs = (
    await runWithCheckpoint(checkpoint, 'pricingauditlogs', resume, async () => {
      const docs = await db.collection('pricingauditlogs').find().toArray();
      for (const a of docs) {
        const id = mongoIdToUuid('pricingauditlogs', a._id)!;
        await pools.catalog.query(
          `INSERT INTO pricing_audit_logs (id, legacy_mongo_id, admin_id, admin_name, admin_email, target_type, target_id, target_name, category_name, old_values, new_values, reason, version, ip_address, created_at, action)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
           ON CONFLICT (legacy_mongo_id) DO NOTHING`,
          [
            id,
            a._id.toString(),
            mongoIdToUuid('users', a.adminId),
            String(a.adminName || 'Admin'),
            a.adminEmail ? String(a.adminEmail) : null,
            enumOrDefault(a.targetType, ['SERVICE', 'CATEGORY', 'COUPON', 'GLOBAL_RULE'] as const, 'SERVICE'),
            a.targetId ? String(a.targetId) : null,
            String(a.targetName || ''),
            a.categoryName ? String(a.categoryName) : null,
            JSON.stringify(a.oldValues || {}),
            JSON.stringify(a.newValues || {}),
            String(a.reason || ''),
            toSafeInt(a.version, 1),
            a.ipAddress ? String(a.ipAddress) : null,
            toSafeDate(a.createdAt) || new Date(),
            String(a.action || 'UPDATED'),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 6. coupons -> db_catalog.coupons
  counts.coupons = (
    await runWithCheckpoint(checkpoint, 'coupons', resume, async () => {
      const docs = await db.collection('coupons').find().toArray();
      for (const c of docs) {
        const id = mongoIdToUuid('coupons', c._id)!;
        const plans = toTextArray(c.applicablePlans)
          .map((p) => p.toUpperCase())
          .filter((p) => ['SINGLE', 'WEEKLY', 'MONTHLY'].includes(p));
        await pools.catalog.query(
          `INSERT INTO coupons (id, legacy_mongo_id, code, description, discount_type, discount_value, max_discount, min_booking_amount, start_date, expiry_date, usage_limit, used_count, per_customer_limit, applicable_categories, applicable_service_ids, applicable_plans, financial_allocation, is_active, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::uuid[],$16::"BookingPlan"[],$17,$18,$19,$20)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET used_count = EXCLUDED.used_count, is_active = EXCLUDED.is_active, updated_at = EXCLUDED.updated_at`,
          [
            id,
            c._id.toString(),
            String(c.code || '').toUpperCase(),
            String(c.description || ''),
            enumOrDefault(c.discountType, ['PERCENTAGE', 'FIXED'] as const, 'PERCENTAGE'),
            toDecimalString(c.discountValue),
            c.maxDiscount != null ? toDecimalString(c.maxDiscount) : null,
            toDecimalString(c.minBookingAmount || 0),
            toSafeDate(c.startDate) || toSafeDate(c.createdAt) || new Date(),
            toSafeDate(c.expiryDate),
            toSafeInt(c.usageLimit, 0),
            toSafeInt(c.usedCount, 0),
            toSafeInt(c.perCustomerLimit, 1),
            toTextArray(c.applicableCategories),
            toUuidArray('services', c.applicableServices),
            plans,
            enumOrDefault(c.financialAllocation, ['CAREPULSE', 'PROVIDER', 'PROPORTIONAL'] as const, 'CAREPULSE'),
            c.isActive !== false,
            toSafeDate(c.createdAt) || new Date(),
            toSafeDate(c.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 7. cancellationpolicies -> db_payment.cancellation_policies
  counts.cancellationpolicies = (
    await runWithCheckpoint(checkpoint, 'cancellationpolicies', resume, async () => {
      const docs = await db.collection('cancellationpolicies').find().toArray();
      for (const cp of docs) {
        const id = mongoIdToUuid('cancellationpolicies', cp._id)!;
        await pools.payment.query(
          `INSERT INTO cancellation_policies (id, legacy_mongo_id, policy_name, full_refund_hours_before, partial_refund_hours_before, partial_refund_percentage, late_cancellation_percentage, provider_cancellation_refund_percentage, is_default, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET full_refund_hours_before = EXCLUDED.full_refund_hours_before, partial_refund_percentage = EXCLUDED.partial_refund_percentage, is_default = EXCLUDED.is_default, updated_at = EXCLUDED.updated_at`,
          [
            id,
            cp._id.toString(),
            String(cp.policyName || 'Default Cancellation Policy'),
            toSafeInt(cp.fullRefundHoursBefore, 24),
            toSafeInt(cp.partialRefundHoursBefore, 12),
            toSafeInt(cp.partialRefundPercentage, 50),
            toSafeInt(cp.lateCancellationPercentage, 0),
            toSafeInt(cp.providerCancellationRefundPercentage, 100),
            Boolean(cp.isDefault),
            toSafeDate(cp.createdAt) || new Date(),
            toSafeDate(cp.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 8. users -> db_identity.users (two-pass for self-referential blockedBy / referredBy)
  counts.users = (
    await runWithCheckpoint(checkpoint, 'users', resume, async () => {
      const users = await db.collection('users').find().toArray();
      const userIdSet = new Set(users.map((u) => mongoIdToUuid('users', u._id)!));
      for (const u of users) {
        const id = mongoIdToUuid('users', u._id)!;
        const email =
          u.email && String(u.email).trim()
            ? String(u.email).trim().toLowerCase()
            : `legacy_${u._id.toString()}@phone.vitlojas.local`;
        await pools.identity.query(
          `INSERT INTO users (id, legacy_mongo_id, care_pulse_id, auth_provider_id, email, phone, is_phone_verified, is_email_verified, role, plan, preferences, verification_status, rejection_reason, is_guest, is_active, is_blocked, blocked_at, blocked_reason, is_legacy_account, requires_verification, token_version, last_logout_all_at, password_hash, reset_password_token_hash, reset_password_expires, is_deleted, deleted_at, referral_code, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET phone = EXCLUDED.phone, role = EXCLUDED.role, verification_status = EXCLUDED.verification_status, token_version = EXCLUDED.token_version, is_active = EXCLUDED.is_active, is_blocked = EXCLUDED.is_blocked, referral_code = EXCLUDED.referral_code, updated_at = EXCLUDED.updated_at`,
          [
            id,
            u._id.toString(),
            u.carePulseId || null,
            u.authProviderId || null,
            email,
            u.phone || null,
            Boolean(u.isPhoneVerified),
            Boolean(u.isEmailVerified),
            enumOrDefault(u.role, ['CUSTOMER', 'PROVIDER', 'CLINIC', 'LAB', 'LAB_EMPLOYEE', 'ADMIN'] as const, 'CUSTOMER'),
            String(u.plan || 'standard'),
            JSON.stringify(u.preferences || {}),
            enumOrDefault(u.verificationStatus, ['NOT_REQUIRED', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'] as const, 'PENDING_VERIFICATION'),
            u.rejectionReason || null,
            Boolean(u.isGuest),
            u.isActive !== false,
            Boolean(u.isBlocked),
            toSafeDate(u.blockedAt),
            u.blockedReason || null,
            Boolean(u.isLegacyAccount),
            Boolean(u.requiresVerification),
            toSafeInt(u.tokenVersion, 0),
            toSafeDate(u.lastLogoutAllAt),
            u.passwordHash || null,
            u.resetPasswordTokenHash || null,
            toSafeDate(u.resetPasswordExpires),
            Boolean(u.isDeleted),
            toSafeDate(u.deletedAt),
            u.referralCode ? String(u.referralCode).toUpperCase() : null,
            toSafeDate(u.createdAt) || new Date(),
            toSafeDate(u.updatedAt) || new Date(),
          ]
        );
      }

      for (const u of users) {
        const id = mongoIdToUuid('users', u._id)!;
        const blockedBy = mongoIdToUuid('users', u.blockedBy);
        const referredBy = mongoIdToUuid('users', u.referredBy);
        const safeBlockedBy = blockedBy && userIdSet.has(blockedBy) ? blockedBy : null;
        const safeReferredBy = referredBy && userIdSet.has(referredBy) ? referredBy : null;
        if (safeBlockedBy || safeReferredBy) {
          await pools.identity.query(
            `UPDATE users SET blocked_by_user_id = $2, referred_by_user_id = $3 WHERE id = $1`,
            [id, safeBlockedBy, safeReferredBy]
          );
        }
      }
      return users.length;
    })
  ).count;

  // 9. counters -> db_identity.id_counters
  counts.counters = (
    await runWithCheckpoint(checkpoint, 'counters', resume, async () => {
      const docs = await db.collection('counters').find().toArray();
      for (const cnt of docs) {
        await pools.identity.query(
          `INSERT INTO id_counters (key, seq, updated_at) VALUES ($1, $2, NOW())
           ON CONFLICT (key) DO UPDATE SET seq = GREATEST(id_counters.seq, EXCLUDED.seq), updated_at = NOW()`,
          [String(cnt._id), toSafeInt(cnt.seq, 0)]
        );
      }
      return docs.length;
    })
  ).count;

  // 10. policies -> db_compliance.policies
  counts.policies = (
    await runWithCheckpoint(checkpoint, 'policies', resume, async () => {
      const docs = await db.collection('policies').find().toArray();
      for (const p of docs) {
        const id = mongoIdToUuid('policies', p._id)!;
        await pools.compliance.query(
          `INSERT INTO policies (id, legacy_mongo_id, audience, slug, title, category, icon, summary, content, bullet_points, "order", version, effective_date, last_updated_at, is_active, requires_reacceptance, updated_by_admin_id, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET title = EXCLUDED.title, content = EXCLUDED.content, bullet_points = EXCLUDED.bullet_points, version = EXCLUDED.version, is_active = EXCLUDED.is_active, updated_at = EXCLUDED.updated_at`,
          [
            id,
            p._id.toString(),
            enumOrDefault(p.audience, ['CUSTOMER', 'PATIENT', 'PROVIDER', 'LAB', 'ALL'] as const, 'PATIENT'),
            String(p.slug),
            String(p.title),
            String(p.category || 'GENERAL'),
            String(p.icon || 'file-text'),
            String(p.summary || ''),
            String(p.content || ''),
            toTextArray(p.bulletPoints),
            toSafeInt(p.order, 0),
            String(p.version || '1.0'),
            toSafeDate(p.effectiveDate) || new Date(),
            toSafeDate(p.lastUpdatedAt) || new Date(),
            p.isActive !== false,
            Boolean(p.requiresReacceptance),
            mongoIdToUuid('users', p.updatedByAdminId),
            toSafeDate(p.createdAt) || new Date(),
            toSafeDate(p.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 11. authotps -> Ephemeral Redis TTL audit (read-only)
  counts.authotps = (
    await runWithCheckpoint(checkpoint, 'authotps', resume, async () => {
      const activeCount = await db.collection('authotps').countDocuments({ expiresAt: { $gt: new Date() } });
      return activeCount;
    })
  ).count;

  return counts;
}
