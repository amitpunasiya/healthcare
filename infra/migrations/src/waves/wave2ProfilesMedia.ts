import { Db } from 'mongodb';
import path from 'path';
import { v5 as uuidv5 } from 'uuid';
import { VITLOJAS_MIGRATION_NAMESPACE } from '../lib/idMapper';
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
  toUuidArray,
} from '../lib/pgPools';

function deterministicUuid(key: string): string {
  return uuidv5(`vitlojas:child:${key}`, VITLOJAS_MIGRATION_NAMESPACE);
}

const VALID_DOC_TYPES = [
  'AADHAAR',
  'PAN',
  'STUDENT_ID',
  'DEGREE',
  'EXPERIENCE_CERT',
  'LAB_CERT',
  'LAB_LICENSE',
  'OWNER_AADHAAR',
  'OWNER_PAN',
  'DMLT_CERT',
  'OWNERSHIP_PROOF',
  'ADDRESS_PROOF',
  'GST_CERT',
  'OTHER_DOCUMENT',
  'NURSING_DEGREE',
  'NURSING_REG',
  'PROFILE_PHOTO',
  'SELFIE',
  'TEAM_PHOTO',
  'TEAM_QUALIFICATION',
  'TEAM_ID_PROOF',
] as const;

export async function runWave2ProfilesAndMedia(
  db: Db,
  pools: DomainPgPools,
  checkpoint: EtlCheckpointStore,
  resume: boolean,
  fileChecksumsByBasename = new Map<string, { sha256: string; s3Key: string; bucket: string }>()
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};

  // Always keep directory_user_refs synced from users so directory queries work standalone
  const allUsers = await db.collection('users').find().toArray();
  const validUserIdSet = new Set(allUsers.map((u) => mongoIdToUuid('users', u._id)!));
  for (const u of allUsers) {
    const uid = mongoIdToUuid('users', u._id)!;
    const refBy = mongoIdToUuid('users', u.referredBy);
    await pools.directory.query(
      `INSERT INTO directory_user_refs (user_id, care_pulse_id, email, phone, role, verification_status, rejection_reason, is_phone_verified, is_active, is_blocked, blocked_at, blocked_reason, referral_code, referred_by_user_id, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       ON CONFLICT (user_id) DO UPDATE SET care_pulse_id = EXCLUDED.care_pulse_id, email = EXCLUDED.email, phone = EXCLUDED.phone, role = EXCLUDED.role, verification_status = EXCLUDED.verification_status, is_active = EXCLUDED.is_active, is_blocked = EXCLUDED.is_blocked, updated_at = EXCLUDED.updated_at`,
      [
        uid,
        u.carePulseId || null,
        String(u.email || `legacy_${u._id.toString()}@phone.vitlojas.local`).toLowerCase(),
        u.phone || null,
        String(u.role || 'CUSTOMER').toUpperCase(),
        String(u.verificationStatus || 'PENDING_VERIFICATION').toUpperCase(),
        u.rejectionReason || null,
        Boolean(u.isPhoneVerified),
        u.isActive !== false,
        Boolean(u.isBlocked),
        toSafeDate(u.blockedAt),
        u.blockedReason || null,
        u.referralCode || null,
        refBy && validUserIdSet.has(refBy) ? refBy : null,
        toSafeDate(u.createdAt) || new Date(),
        toSafeDate(u.updatedAt) || new Date(),
      ]
    );
  }

  // 1. documents -> db_media.documents
  counts.documents = (
    await runWithCheckpoint(checkpoint, 'documents', resume, async () => {
      const docs = await db.collection('documents').find().toArray();
      const docBucket = process.env.S3_BUCKET_DOCUMENTS || 'vitlojas-documents';
      for (const d of docs) {
        const id = mongoIdToUuid('documents', d._id)!;
        const legacyPath = String(d.filePath || '');
        const baseName = legacyPath ? path.basename(legacyPath) : `${d._id.toString()}.bin`;
        const matched = fileChecksumsByBasename.get(baseName);
        await pools.media.query(
          `INSERT INTO documents (id, legacy_mongo_id, user_id, document_type, original_name, mime_type, file_size, s3_bucket, s3_key, sha256_checksum, legacy_file_path, status, rejection_reason, uploaded_at, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET status = EXCLUDED.status, s3_bucket = EXCLUDED.s3_bucket, s3_key = EXCLUDED.s3_key, sha256_checksum = COALESCE(EXCLUDED.sha256_checksum, documents.sha256_checksum), updated_at = EXCLUDED.updated_at`,
          [
            id,
            d._id.toString(),
            mongoIdToUuid('users', d.userId),
            enumOrDefault(d.documentType, VALID_DOC_TYPES, 'OTHER_DOCUMENT'),
            String(d.originalName || baseName),
            String(d.mimeType || 'application/octet-stream'),
            toSafeInt(d.fileSize, 0),
            matched?.bucket || docBucket,
            matched?.s3Key || `legacy/documents/${baseName}`,
            matched?.sha256 || null,
            legacyPath || null,
            enumOrDefault(d.status, ['NOT_UPLOADED', 'UPLOADED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED'] as const, 'UPLOADED'),
            d.rejectionReason || null,
            toSafeDate(d.uploadedAt) || toSafeDate(d.createdAt) || new Date(),
            toSafeDate(d.createdAt) || new Date(),
            toSafeDate(d.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 2. customerprofiles -> db_directory.customer_profiles + customer_addresses
  counts.customerprofiles = (
    await runWithCheckpoint(checkpoint, 'customerprofiles', resume, async () => {
      const docs = await db.collection('customerprofiles').find().toArray();
      for (const cp of docs) {
        const id = mongoIdToUuid('customerprofiles', cp._id)!;
        const userId = mongoIdToUuid('users', cp.userId)!;
        await pools.directory.query(
          `INSERT INTO customer_profiles (id, legacy_mongo_id, user_id, full_name, gender, dob, photo, emergency_contact, emergency_contact_name, emergency_contact_rel, emergency_contact_phone, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET full_name = EXCLUDED.full_name, photo = EXCLUDED.photo, updated_at = EXCLUDED.updated_at`,
          [
            id,
            cp._id.toString(),
            userId,
            String(cp.fullName || 'Vitlojas Patient'),
            cp.gender || null,
            cp.dob || null,
            cp.photo || null,
            cp.emergencyContact || null,
            cp.emergencyContactDetails?.name || null,
            cp.emergencyContactDetails?.relationship || null,
            cp.emergencyContactDetails?.phone || null,
            toSafeDate(cp.createdAt) || new Date(),
            toSafeDate(cp.updatedAt) || new Date(),
          ]
        );

        await pools.directory.query(`DELETE FROM customer_addresses WHERE customer_profile_id = $1`, [id]);
        const addrs = Array.isArray(cp.addresses) ? cp.addresses : [];
        for (let idx = 0; idx < addrs.length; idx++) {
          const a = addrs[idx];
          await pools.directory.query(
            `INSERT INTO customer_addresses (id, legacy_mongo_id, customer_profile_id, label, address_line_1, address_line_2, city, state, pincode, landmark, is_default)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [
              deterministicUuid(`customer_addr:${cp._id}:${idx}`),
              a._id ? String(a._id) : null,
              id,
              String(a.label || 'Home'),
              String(a.addressLine1 || ''),
              a.addressLine2 || null,
              String(a.city || ''),
              String(a.state || ''),
              String(a.pincode || ''),
              a.landmark || null,
              Boolean(a.isDefault),
            ]
          );
        }
      }
      return docs.length;
    })
  ).count;

  // 3. providerprofiles -> db_directory.provider_profiles + provider_working_hours + provider_workplace_experiences
  counts.providerprofiles = (
    await runWithCheckpoint(checkpoint, 'providerprofiles', resume, async () => {
      const docs = await db.collection('providerprofiles').find().toArray();
      for (const pp of docs) {
        const id = mongoIdToUuid('providerprofiles', pp._id)!;
        const userId = mongoIdToUuid('users', pp.userId)!;
        const categoryId = mongoIdToUuid('servicecategories', pp.category)!;
        const rawAvail = String(pp.availabilityStatus || 'offline').toLowerCase() === 'available' ? 'available' : 'offline';

        await pools.directory.query(
          `INSERT INTO provider_profiles (id, legacy_mongo_id, user_id, full_name, photo, category_id, qualification, experience_years, experience_type, experience_value, college_name, student_id_number, course_name, course_start_year, course_completion_year, course_status, degree_doc_id, student_id_doc_id, profile_photo_doc_id, selfie_doc_id, experience_cert_doc_id, lab_cert_doc_id, aadhaar_doc_id, pan_doc_id, aadhaar_number, pan_number, is_nurse, nursing_qualification, nursing_registration_number, nursing_degree_doc_id, nursing_registration_doc_id, bio, services_offered_ids, charges_per_session, home_visit_available, clinic_visit_available, gender, service_locations, is_available, availability_status, last_availability_toggle_at, registration_progress, current_registration_step, completed_steps, bank_account_holder_name, bank_account_number, bank_ifsc_code, bank_name, bank_is_submitted, last_registration_activity_at, registration_completed_at, is_cash_settlement_overdue, cash_settlement_restricted_at, overdue_settlement_count, earliest_overdue_deadline, cash_settlement_restriction_reason, rating, review_count, address, house_number, building_name, street, landmark, city, district, state, pincode, latitude, longitude, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33::uuid[],$34,$35,$36,$37,$38,$39,$40,$41,$42,$43,$44,$45,$46,$47,$48,$49,$50,$51,$52,$53,$54,$55,$56,$57,$58,$59,$60,$61,$62,$63,$64,$65,$66,$67,$68,$69,$70,$71)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET full_name = EXCLUDED.full_name, photo = EXCLUDED.photo, is_available = EXCLUDED.is_available, availability_status = EXCLUDED.availability_status, is_cash_settlement_overdue = EXCLUDED.is_cash_settlement_overdue, rating = EXCLUDED.rating, review_count = EXCLUDED.review_count, updated_at = EXCLUDED.updated_at`,
          [
            id,
            pp._id.toString(),
            userId,
            String(pp.fullName || 'Vitlojas Specialist'),
            pp.photo || null,
            categoryId,
            String(pp.qualification || ''),
            toSafeInt(pp.experienceYears, 0),
            enumOrDefault(pp.experienceType, ['FRESHER', 'MONTHS', 'YEARS'] as const, 'YEARS'),
            toSafeInt(pp.experienceValue ?? pp.experienceYears, 0),
            pp.education?.collegeName || null,
            pp.education?.studentIdNumber || null,
            pp.education?.courseName || null,
            pp.education?.startYear != null ? toSafeInt(pp.education.startYear) : null,
            pp.education?.completionYear != null ? toSafeInt(pp.education.completionYear) : null,
            pp.education?.courseStatus ? enumOrDefault(pp.education.courseStatus, ['CURRENTLY_STUDYING', 'COMPLETED'] as const, 'COMPLETED') : null,
            mongoIdToUuid('documents', pp.degreeDocId),
            mongoIdToUuid('documents', pp.studentIdDocId),
            mongoIdToUuid('documents', pp.profilePhotoDocId),
            mongoIdToUuid('documents', pp.selfieDocId),
            mongoIdToUuid('documents', pp.experienceCertDocId),
            mongoIdToUuid('documents', pp.labCertDocId),
            mongoIdToUuid('documents', pp.aadhaarDocId),
            mongoIdToUuid('documents', pp.panDocId),
            pp.aadhaarNumber || null,
            pp.panNumber || null,
            Boolean(pp.isNurse),
            pp.nursingDetails?.qualification || null,
            pp.nursingDetails?.registrationNumber || null,
            mongoIdToUuid('documents', pp.nursingDetails?.degreeDocId),
            mongoIdToUuid('documents', pp.nursingDetails?.registrationDocId),
            pp.bio || null,
            toUuidArray('services', pp.servicesOffered),
            toDecimalString(pp.chargesPerSession || 0),
            pp.homeVisitAvailable !== false,
            Boolean(pp.clinicVisitAvailable),
            enumOrDefault(pp.gender, ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'] as const, 'UNDISCLOSED'),
            toTextArray(pp.serviceLocations),
            Boolean(pp.isAvailable),
            rawAvail,
            toSafeDate(pp.lastAvailabilityToggleAt),
            toSafeInt(pp.registrationProgress, 0),
            toSafeInt(pp.currentRegistrationStep, 1),
            toTextArray(pp.completedSteps),
            pp.bankDetails?.accountHolderName || null,
            pp.bankDetails?.accountNumber || null,
            pp.bankDetails?.ifscCode || null,
            pp.bankDetails?.bankName || null,
            Boolean(pp.bankDetails?.isSubmitted),
            toSafeDate(pp.lastRegistrationActivityAt),
            toSafeDate(pp.registrationCompletedAt),
            Boolean(pp.isCashSettlementOverdue),
            toSafeDate(pp.cashSettlementRestrictedAt),
            toSafeInt(pp.overdueSettlementCount, 0),
            toSafeDate(pp.earliestOverdueDeadline),
            pp.cashSettlementRestrictionReason || null,
            toDecimalString(pp.rating || 5),
            toSafeInt(pp.reviewCount, 0),
            pp.address || null,
            pp.houseNumber || null,
            pp.buildingName || null,
            pp.street || null,
            pp.landmark || null,
            pp.city || null,
            pp.district || null,
            pp.state || null,
            pp.pincode || null,
            toSafeFloat(pp.latitude),
            toSafeFloat(pp.longitude),
            toSafeDate(pp.createdAt) || new Date(),
            toSafeDate(pp.updatedAt) || new Date(),
          ]
        );

        await pools.directory.query(`DELETE FROM provider_working_hours WHERE provider_profile_id = $1`, [id]);
        for (let idx = 0; idx < (pp.workingHours || []).length; idx++) {
          const wh = pp.workingHours[idx];
          await pools.directory.query(
            `INSERT INTO provider_working_hours (id, provider_profile_id, day, available, start_time, end_time) VALUES ($1,$2,$3,$4,$5,$6)`,
            [
              deterministicUuid(`prov_wh:${pp._id}:${idx}`),
              id,
              String(wh.day || 'Monday'),
              wh.available !== false,
              String(wh.startTime || '09:00'),
              String(wh.endTime || '18:00'),
            ]
          );
        }

        await pools.directory.query(`DELETE FROM provider_workplace_experiences WHERE provider_profile_id = $1`, [id]);
        for (let idx = 0; idx < (pp.experienceWorkplaces || []).length; idx++) {
          const wp = pp.experienceWorkplaces[idx];
          await pools.directory.query(
            `INSERT INTO provider_workplace_experiences (id, provider_profile_id, facility_name, from_year, to_year, certificate_doc_id) VALUES ($1,$2,$3,$4,$5,$6)`,
            [
              deterministicUuid(`prov_wp:${pp._id}:${idx}`),
              id,
              String(wp.facilityName || 'Clinic'),
              toSafeInt(wp.fromYear, 2020),
              toSafeInt(wp.toYear, 2024),
              mongoIdToUuid('documents', wp.certificateDocId),
            ]
          );
        }
      }
      return docs.length;
    })
  ).count;

  // 4. labprofiles -> db_directory.lab_profiles + lab_opening_hours + lab_custom_pricing
  counts.labprofiles = (
    await runWithCheckpoint(checkpoint, 'labprofiles', resume, async () => {
      const docs = await db.collection('labprofiles').find().toArray();
      for (const lp of docs) {
        const id = mongoIdToUuid('labprofiles', lp._id)!;
        await pools.directory.query(
          `INSERT INTO lab_profiles (id, legacy_mongo_id, user_id, lab_name, business_type, contact_person, phone, email, lab_cert_number, lab_cert_doc_id, lab_license_number, lab_license_doc_id, address_line_1, address_line_2, landmark, city, district, state, pincode, latitude, longitude, owner_full_name, owner_dob, owner_photo, owner_photo_doc_id, owner_aadhaar_doc_id, owner_pan_doc_id, dmlt_qualification, dmlt_cert_number, dmlt_cert_doc_id, ownership_proof_doc_id, address_proof_doc_id, gst_number, gst_cert_doc_id, other_doc_ids, registration_progress, current_registration_step, completed_steps, last_registration_activity_at, registration_completed_at, photos, description, tests_offered_ids, home_sample_collection_available, lab_visit_available, home_collection_fee, visiting_charge_threshold, visiting_charge_amount, rating, review_count, report_turnaround_hours, is_verified_by_admin, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35::uuid[],$36,$37,$38,$39,$40,$41,$42,$43::uuid[],$44,$45,$46,$47,$48,$49,$50,$51,$52,$53,$54)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET lab_name = EXCLUDED.lab_name, owner_photo = EXCLUDED.owner_photo, is_verified_by_admin = EXCLUDED.is_verified_by_admin, updated_at = EXCLUDED.updated_at`,
          [
            id,
            lp._id.toString(),
            mongoIdToUuid('users', lp.userId)!,
            String(lp.labName || 'Diagnostic Laboratory'),
            lp.businessType || 'Diagnostic Pathology Laboratory',
            String(lp.contactPerson || 'Owner'),
            String(lp.phone || ''),
            String(lp.email || ''),
            lp.labCertNumber || null,
            mongoIdToUuid('documents', lp.labCertDocId),
            lp.labLicenseNumber || null,
            mongoIdToUuid('documents', lp.labLicenseDocId),
            String(lp.addressLine1 || ''),
            lp.addressLine2 || null,
            lp.landmark || null,
            String(lp.city || ''),
            lp.district || null,
            String(lp.state || ''),
            String(lp.pincode || ''),
            toSafeFloat(lp.latitude),
            toSafeFloat(lp.longitude),
            lp.ownerFullName || null,
            lp.ownerDob || null,
            lp.ownerPhoto || null,
            mongoIdToUuid('documents', lp.ownerPhotoDocId),
            mongoIdToUuid('documents', lp.ownerAadhaarDocId),
            mongoIdToUuid('documents', lp.ownerPanDocId),
            lp.dmltQualification || null,
            lp.dmltCertNumber || null,
            mongoIdToUuid('documents', lp.dmltCertDocId),
            mongoIdToUuid('documents', lp.ownershipProofDocId),
            mongoIdToUuid('documents', lp.addressProofDocId),
            lp.gstNumber || null,
            mongoIdToUuid('documents', lp.gstCertDocId),
            toUuidArray('documents', lp.otherDocIds),
            toSafeInt(lp.registrationProgress, 0),
            toSafeInt(lp.currentRegistrationStep, 1),
            toTextArray(lp.completedSteps),
            toSafeDate(lp.lastRegistrationActivityAt),
            toSafeDate(lp.registrationCompletedAt),
            toTextArray(lp.photos),
            lp.description || null,
            toUuidArray('services', lp.testsOffered),
            lp.homeSampleCollectionAvailable !== false,
            lp.labVisitAvailable !== false,
            toDecimalString(lp.homeCollectionFee || 0),
            toDecimalString(lp.visitingChargeThreshold ?? 350),
            toDecimalString(lp.visitingChargeAmount ?? 30),
            toDecimalString(lp.rating || 5),
            toSafeInt(lp.reviewCount, 0),
            toSafeInt(lp.reportTurnaroundHours, 24),
            Boolean(lp.isVerifiedByAdmin),
            toSafeDate(lp.createdAt) || new Date(),
            toSafeDate(lp.updatedAt) || new Date(),
          ]
        );

        await pools.directory.query(`DELETE FROM lab_opening_hours WHERE lab_profile_id = $1`, [id]);
        for (let idx = 0; idx < (lp.openingHours || []).length; idx++) {
          const oh = lp.openingHours[idx];
          await pools.directory.query(
            `INSERT INTO lab_opening_hours (id, lab_profile_id, day, available, start_time, end_time) VALUES ($1,$2,$3,$4,$5,$6)`,
            [
              deterministicUuid(`lab_oh:${lp._id}:${idx}`),
              id,
              String(oh.day || 'Monday'),
              oh.available !== false,
              String(oh.startTime || '08:00'),
              String(oh.endTime || '20:00'),
            ]
          );
        }

        await pools.directory.query(`DELETE FROM lab_custom_pricing WHERE lab_profile_id = $1`, [id]);
        for (const cp of lp.customPricing || []) {
          const svcId = mongoIdToUuid('services', cp.serviceId);
          if (!svcId) continue;
          await pools.directory.query(
            `INSERT INTO lab_custom_pricing (id, lab_profile_id, service_id, custom_price, is_enabled)
             VALUES ($1,$2,$3,$4,$5)
             ON CONFLICT (lab_profile_id, service_id) DO UPDATE SET custom_price = EXCLUDED.custom_price, is_enabled = EXCLUDED.is_enabled`,
            [
              deterministicUuid(`lab_price:${lp._id}:${svcId}`),
              id,
              svcId,
              toDecimalString(cp.customPrice || 0),
              cp.isEnabled !== false,
            ]
          );
        }
      }
      return docs.length;
    })
  ).count;

  // 5. clinicprofiles -> db_directory.clinic_profiles + clinic_opening_hours
  counts.clinicprofiles = (
    await runWithCheckpoint(checkpoint, 'clinicprofiles', resume, async () => {
      const docs = await db.collection('clinicprofiles').find().toArray();
      for (const cl of docs) {
        const id = mongoIdToUuid('clinicprofiles', cl._id)!;
        await pools.directory.query(
          `INSERT INTO clinic_profiles (id, legacy_mongo_id, user_id, clinic_name, owner_contact_person, phone, email, address_line_1, address_line_2, city, state, pincode, google_maps_url, latitude, longitude, photos, description, services_offered_ids, home_visit_available, associated_provider_ids, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::uuid[],$19,$20::uuid[],$21,$22)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET clinic_name = EXCLUDED.clinic_name, updated_at = EXCLUDED.updated_at`,
          [
            id,
            cl._id.toString(),
            mongoIdToUuid('users', cl.userId)!,
            String(cl.clinicName || 'Clinic'),
            String(cl.ownerContactPerson || ''),
            String(cl.phone || ''),
            String(cl.email || ''),
            String(cl.addressLine1 || ''),
            cl.addressLine2 || null,
            String(cl.city || ''),
            String(cl.state || ''),
            String(cl.pincode || ''),
            cl.googleMapsUrl || null,
            toSafeFloat(cl.latitude),
            toSafeFloat(cl.longitude),
            toTextArray(cl.photos),
            cl.description || null,
            toUuidArray('services', cl.servicesOffered),
            Boolean(cl.homeVisitAvailable),
            toUuidArray('providerprofiles', cl.associatedProviders),
            toSafeDate(cl.createdAt) || new Date(),
            toSafeDate(cl.updatedAt) || new Date(),
          ]
        );

        await pools.directory.query(`DELETE FROM clinic_opening_hours WHERE clinic_profile_id = $1`, [id]);
        for (let idx = 0; idx < (cl.openingHours || []).length; idx++) {
          const oh = cl.openingHours[idx];
          await pools.directory.query(
            `INSERT INTO clinic_opening_hours (id, clinic_profile_id, day, available, start_time, end_time) VALUES ($1,$2,$3,$4,$5,$6)`,
            [
              deterministicUuid(`clinic_oh:${cl._id}:${idx}`),
              id,
              String(oh.day || 'Monday'),
              oh.available !== false,
              String(oh.startTime || '09:00'),
              String(oh.endTime || '19:00'),
            ]
          );
        }
      }
      return docs.length;
    })
  ).count;

  // 6. providerteammembers -> db_directory.provider_team_members
  counts.providerteammembers = (
    await runWithCheckpoint(checkpoint, 'providerteammembers', resume, async () => {
      const docs = await db.collection('providerteammembers').find().toArray();
      for (const m of docs) {
        const id = mongoIdToUuid('providerteammembers', m._id)!;
        await pools.directory.query(
          `INSERT INTO provider_team_members (id, legacy_mongo_id, provider_user_id, provider_profile_id, full_name, photo, photo_doc_id, phone, gender, category, qualification, experience_years, specialization, qualification_doc_ids, id_proof_doc_id, verification_status, rejection_reason, is_active, rating, review_count, notes, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::uuid[],$15,$16,$17,$18,$19,$20,$21,$22,$23)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET full_name = EXCLUDED.full_name, verification_status = EXCLUDED.verification_status, is_active = EXCLUDED.is_active, updated_at = EXCLUDED.updated_at`,
          [
            id,
            m._id.toString(),
            mongoIdToUuid('users', m.providerUserId)!,
            mongoIdToUuid('providerprofiles', m.providerProfileId),
            String(m.fullName || 'Team Member'),
            String(m.photo || ''),
            mongoIdToUuid('documents', m.photoDocId),
            String(m.phone || ''),
            enumOrDefault(m.gender, ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'] as const, 'UNDISCLOSED'),
            String(m.category || 'Physiotherapy'),
            String(m.qualification || ''),
            toSafeInt(m.experienceYears, 0),
            m.specialization || null,
            toUuidArray('documents', m.qualificationDocIds),
            mongoIdToUuid('documents', m.idProofDocId),
            enumOrDefault(m.verificationStatus, ['PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'] as const, 'PENDING_VERIFICATION'),
            m.rejectionReason || null,
            m.isActive !== false,
            toDecimalString(m.rating || 5),
            toSafeInt(m.reviewCount, 0),
            m.notes || null,
            toSafeDate(m.createdAt) || new Date(),
            toSafeDate(m.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 7. diagnosticemployees -> db_directory.diagnostic_employees
  counts.diagnosticemployees = (
    await runWithCheckpoint(checkpoint, 'diagnosticemployees', resume, async () => {
      const docs = await db.collection('diagnosticemployees').find().toArray();
      for (const e of docs) {
        const id = mongoIdToUuid('diagnosticemployees', e._id)!;
        await pools.directory.query(
          `INSERT INTO diagnostic_employees (id, legacy_mongo_id, lab_id, lab_owner_user_id, user_id, employee_id, full_name, phone, email, dob, gender, photo, photo_doc_id, professional_category, qualification, experience_years, specialization, previous_work_experience, dmlt_cert_doc_id, qualification_doc_id, id_proof_doc_id, other_doc_ids, verification_status, lifecycle_stage, rejection_reason, role, is_active, is_suspended, is_available, joining_date, rating, review_count, notes, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::uuid[],$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET verification_status = EXCLUDED.verification_status, lifecycle_stage = EXCLUDED.lifecycle_stage, is_active = EXCLUDED.is_active, is_suspended = EXCLUDED.is_suspended, updated_at = EXCLUDED.updated_at`,
          [
            id,
            e._id.toString(),
            mongoIdToUuid('labprofiles', e.labId)!,
            mongoIdToUuid('users', e.labOwnerUserId),
            mongoIdToUuid('users', e.userId)!,
            String(e.employeeId || `VIT-LAB-${e._id.toString().slice(-4).toUpperCase()}`),
            String(e.fullName || 'Lab Employee'),
            String(e.phone || ''),
            e.email || null,
            e.dob || null,
            enumOrDefault(e.gender, ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'] as const, 'UNDISCLOSED'),
            String(e.photo || ''),
            mongoIdToUuid('documents', e.photoDocId),
            String(e.professionalCategory || 'Phlebotomist'),
            String(e.qualification || 'DMLT'),
            toSafeInt(e.experienceYears, 0),
            String(e.specialization || ''),
            String(e.previousWorkExperience || ''),
            mongoIdToUuid('documents', e.dmltCertDocId),
            mongoIdToUuid('documents', e.qualificationDocId),
            mongoIdToUuid('documents', e.idProofDocId),
            toUuidArray('documents', e.otherDocIds),
            enumOrDefault(e.verificationStatus, ['PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'] as const, 'PENDING_VERIFICATION'),
            enumOrDefault(
              e.lifecycleStage,
              ['CREATED', 'PHONE_VERIFICATION_PENDING', 'DOCUMENTS_PENDING', 'UNDER_REVIEW', 'VERIFIED', 'ACTIVE', 'REJECTED', 'INACTIVE', 'SUSPENDED'] as const,
              'UNDER_REVIEW'
            ),
            e.rejectionReason || null,
            enumOrDefault(e.role, ['PHLEBOTOMIST', 'LAB_TECHNICIAN', 'SAMPLE_COLLECTOR', 'COORDINATOR'] as const, 'PHLEBOTOMIST'),
            e.isActive !== false,
            Boolean(e.isSuspended),
            e.isAvailable !== false,
            toSafeDate(e.joiningDate) || toSafeDate(e.createdAt) || new Date(),
            toDecimalString(e.rating || 5),
            toSafeInt(e.reviewCount, 0),
            e.notes || null,
            toSafeDate(e.createdAt) || new Date(),
            toSafeDate(e.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 8. invites -> db_identity.invites
  counts.invites = (
    await runWithCheckpoint(checkpoint, 'invites', resume, async () => {
      const docs = await db.collection('invites').find().toArray();
      for (const inv of docs) {
        const id = mongoIdToUuid('invites', inv._id)!;
        const invitedId = mongoIdToUuid('users', inv.invitedUserId);
        await pools.identity.query(
          `INSERT INTO invites (id, legacy_mongo_id, inviter_user_id, referral_code, invited_user_id, invited_user_role, status, channel, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (legacy_mongo_id) DO UPDATE SET status = EXCLUDED.status, invited_user_id = EXCLUDED.invited_user_id, updated_at = EXCLUDED.updated_at`,
          [
            id,
            inv._id.toString(),
            mongoIdToUuid('users', inv.inviterUserId)!,
            String(inv.referralCode || ''),
            invitedId && validUserIdSet.has(invitedId) ? invitedId : null,
            inv.invitedUserRole || null,
            enumOrDefault(inv.status, ['PENDING', 'REGISTERED'] as const, 'PENDING'),
            String(inv.channel || 'NATIVE_SHARE'),
            toSafeDate(inv.createdAt) || new Date(),
            toSafeDate(inv.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  // 9. auditlogs -> db_identity.audit_logs
  counts.auditlogs = (
    await runWithCheckpoint(checkpoint, 'auditlogs', resume, async () => {
      const docs = await db.collection('auditlogs').find().toArray();
      for (const al of docs) {
        const id = mongoIdToUuid('auditlogs', al._id)!;
        await pools.identity.query(
          `INSERT INTO audit_logs (id, legacy_mongo_id, admin_id, target_user_id, action, reason, metadata, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (legacy_mongo_id) DO NOTHING`,
          [
            id,
            al._id.toString(),
            mongoIdToUuid('users', al.adminId)!,
            mongoIdToUuid('users', al.targetUserId)!,
            enumOrDefault(al.action, ['BLOCK', 'UNBLOCK', 'ROLE_CHANGE', 'STATUS_CHANGE'] as const, 'STATUS_CHANGE'),
            String(al.reason || ''),
            JSON.stringify(al.metadata || {}),
            toSafeDate(al.createdAt) || new Date(),
            toSafeDate(al.updatedAt) || new Date(),
          ]
        );
      }
      return docs.length;
    })
  ).count;

  return counts;
}
