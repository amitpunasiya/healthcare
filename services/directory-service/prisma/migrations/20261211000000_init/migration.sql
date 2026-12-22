-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "GenderType" AS ENUM ('MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED');

-- CreateEnum
CREATE TYPE "ExperienceType" AS ENUM ('FRESHER', 'MONTHS', 'YEARS');

-- CreateEnum
CREATE TYPE "CourseStatus" AS ENUM ('CURRENTLY_STUDYING', 'COMPLETED');

-- CreateEnum
CREATE TYPE "AvailabilityStatus" AS ENUM ('available', 'offline');

-- CreateEnum
CREATE TYPE "StaffVerificationStatus" AS ENUM ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "EmployeeLifecycleStage" AS ENUM ('CREATED', 'PHONE_VERIFICATION_PENDING', 'DOCUMENTS_PENDING', 'UNDER_REVIEW', 'VERIFIED', 'ACTIVE', 'REJECTED', 'INACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "DiagnosticEmployeeRole" AS ENUM ('PHLEBOTOMIST', 'LAB_TECHNICIAN', 'SAMPLE_COLLECTOR', 'COORDINATOR');

-- CreateTable
CREATE TABLE "customer_profiles" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "user_id" UUID NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "gender" VARCHAR(32),
    "dob" VARCHAR(32),
    "photo" TEXT,
    "emergency_contact" VARCHAR(32),
    "emergency_contact_name" VARCHAR(120),
    "emergency_contact_rel" VARCHAR(64),
    "emergency_contact_phone" VARCHAR(32),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "customer_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_addresses" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "customer_profile_id" UUID NOT NULL,
    "label" VARCHAR(64) NOT NULL,
    "address_line_1" TEXT NOT NULL,
    "address_line_2" TEXT,
    "city" VARCHAR(100) NOT NULL,
    "state" VARCHAR(100) NOT NULL,
    "pincode" VARCHAR(12) NOT NULL,
    "landmark" VARCHAR(150),
    "is_default" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "customer_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_profiles" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "user_id" UUID NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "photo" TEXT,
    "category_id" UUID NOT NULL,
    "qualification" VARCHAR(200) NOT NULL,
    "experience_years" INTEGER NOT NULL DEFAULT 0,
    "experience_type" "ExperienceType" NOT NULL DEFAULT 'YEARS',
    "experience_value" INTEGER NOT NULL DEFAULT 0,
    "college_name" TEXT,
    "student_id_number" TEXT,
    "course_name" TEXT,
    "course_start_year" INTEGER,
    "course_completion_year" INTEGER,
    "course_status" "CourseStatus" DEFAULT 'COMPLETED',
    "degree_doc_id" UUID,
    "student_id_doc_id" UUID,
    "profile_photo_doc_id" UUID,
    "selfie_doc_id" UUID,
    "experience_cert_doc_id" UUID,
    "lab_cert_doc_id" UUID,
    "aadhaar_doc_id" UUID,
    "pan_doc_id" UUID,
    "aadhaar_number" VARCHAR(32),
    "pan_number" VARCHAR(32),
    "is_nurse" BOOLEAN NOT NULL DEFAULT false,
    "nursing_qualification" TEXT,
    "nursing_registration_number" TEXT,
    "nursing_degree_doc_id" UUID,
    "nursing_registration_doc_id" UUID,
    "bio" TEXT,
    "services_offered_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "charges_per_session" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "home_visit_available" BOOLEAN NOT NULL DEFAULT true,
    "clinic_visit_available" BOOLEAN NOT NULL DEFAULT false,
    "gender" "GenderType" NOT NULL DEFAULT 'UNDISCLOSED',
    "service_locations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_available" BOOLEAN NOT NULL DEFAULT false,
    "availability_status" "AvailabilityStatus" NOT NULL DEFAULT 'offline',
    "last_availability_toggle_at" TIMESTAMPTZ(6),
    "registration_progress" INTEGER NOT NULL DEFAULT 0,
    "current_registration_step" INTEGER NOT NULL DEFAULT 1,
    "completed_steps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "bank_account_holder_name" TEXT,
    "bank_account_number" TEXT,
    "bank_ifsc_code" VARCHAR(20),
    "bank_name" TEXT,
    "bank_is_submitted" BOOLEAN NOT NULL DEFAULT false,
    "last_registration_activity_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "registration_completed_at" TIMESTAMPTZ(6),
    "is_cash_settlement_overdue" BOOLEAN NOT NULL DEFAULT false,
    "cash_settlement_restricted_at" TIMESTAMPTZ(6),
    "overdue_settlement_count" INTEGER NOT NULL DEFAULT 0,
    "earliest_overdue_deadline" TIMESTAMPTZ(6),
    "cash_settlement_restriction_reason" TEXT,
    "rating" DECIMAL(3,2) NOT NULL DEFAULT 5.0,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "address" TEXT,
    "house_number" TEXT,
    "building_name" TEXT,
    "street" TEXT,
    "landmark" TEXT,
    "city" VARCHAR(100),
    "district" VARCHAR(100),
    "state" VARCHAR(100),
    "pincode" VARCHAR(12),
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "provider_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_working_hours" (
    "id" UUID NOT NULL,
    "provider_profile_id" UUID NOT NULL,
    "day" VARCHAR(16) NOT NULL,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "start_time" VARCHAR(8) NOT NULL DEFAULT '09:00',
    "end_time" VARCHAR(8) NOT NULL DEFAULT '18:00',

    CONSTRAINT "provider_working_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_workplace_experiences" (
    "id" UUID NOT NULL,
    "provider_profile_id" UUID NOT NULL,
    "facility_name" VARCHAR(200) NOT NULL,
    "from_year" INTEGER NOT NULL,
    "to_year" INTEGER NOT NULL,
    "certificate_doc_id" UUID,

    CONSTRAINT "provider_workplace_experiences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_team_members" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "provider_user_id" UUID NOT NULL,
    "provider_profile_id" UUID,
    "full_name" VARCHAR(150) NOT NULL,
    "photo" TEXT NOT NULL,
    "photo_doc_id" UUID,
    "phone" VARCHAR(20) NOT NULL,
    "gender" "GenderType" NOT NULL DEFAULT 'OTHER',
    "category" VARCHAR(100) NOT NULL,
    "qualification" VARCHAR(200) NOT NULL,
    "experience_years" INTEGER NOT NULL DEFAULT 0,
    "specialization" TEXT DEFAULT '',
    "qualification_doc_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "id_proof_doc_id" UUID,
    "verification_status" "StaffVerificationStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "rejection_reason" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "rating" DECIMAL(3,2) NOT NULL DEFAULT 4.9,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "provider_team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_profiles" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "user_id" UUID NOT NULL,
    "lab_name" VARCHAR(200) NOT NULL,
    "business_type" TEXT DEFAULT 'Diagnostic Pathology Laboratory',
    "contact_person" VARCHAR(150) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "lab_cert_number" TEXT,
    "lab_cert_doc_id" UUID,
    "lab_license_number" TEXT,
    "lab_license_doc_id" UUID,
    "address_line_1" TEXT NOT NULL,
    "address_line_2" TEXT,
    "landmark" TEXT,
    "city" VARCHAR(100) NOT NULL,
    "district" VARCHAR(100),
    "state" VARCHAR(100) NOT NULL,
    "pincode" VARCHAR(12) NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "owner_full_name" TEXT,
    "owner_dob" TEXT,
    "owner_photo" TEXT,
    "owner_photo_doc_id" UUID,
    "owner_aadhaar_doc_id" UUID,
    "owner_pan_doc_id" UUID,
    "dmlt_qualification" TEXT,
    "dmlt_cert_number" TEXT,
    "dmlt_cert_doc_id" UUID,
    "ownership_proof_doc_id" UUID,
    "address_proof_doc_id" UUID,
    "gst_number" TEXT,
    "gst_cert_doc_id" UUID,
    "other_doc_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "registration_progress" INTEGER NOT NULL DEFAULT 100,
    "current_registration_step" INTEGER NOT NULL DEFAULT 1,
    "completed_steps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "last_registration_activity_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "registration_completed_at" TIMESTAMPTZ(6),
    "photos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "description" TEXT,
    "tests_offered_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "home_sample_collection_available" BOOLEAN NOT NULL DEFAULT true,
    "lab_visit_available" BOOLEAN NOT NULL DEFAULT true,
    "home_collection_fee" DECIMAL(12,2) NOT NULL DEFAULT 150,
    "visiting_charge_threshold" DECIMAL(12,2) NOT NULL DEFAULT 350,
    "visiting_charge_amount" DECIMAL(12,2) NOT NULL DEFAULT 30,
    "rating" DECIMAL(3,2) NOT NULL DEFAULT 4.8,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "report_turnaround_hours" INTEGER NOT NULL DEFAULT 24,
    "is_verified_by_admin" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "lab_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_opening_hours" (
    "id" UUID NOT NULL,
    "lab_profile_id" UUID NOT NULL,
    "day" VARCHAR(16) NOT NULL,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "start_time" VARCHAR(8) NOT NULL DEFAULT '07:00',
    "end_time" VARCHAR(8) NOT NULL DEFAULT '19:00',

    CONSTRAINT "lab_opening_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_custom_pricing" (
    "id" UUID NOT NULL,
    "lab_profile_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "custom_price" DECIMAL(12,2) NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "lab_custom_pricing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "diagnostic_employees" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "lab_id" UUID NOT NULL,
    "lab_owner_user_id" UUID,
    "user_id" UUID NOT NULL,
    "employee_id" VARCHAR(32) NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "email" VARCHAR(255),
    "dob" VARCHAR(32),
    "gender" "GenderType" NOT NULL DEFAULT 'OTHER',
    "photo" TEXT NOT NULL,
    "photo_doc_id" UUID,
    "professional_category" TEXT NOT NULL DEFAULT 'Phlebotomist',
    "qualification" TEXT NOT NULL DEFAULT 'DMLT / Certified Phlebotomist',
    "experience_years" INTEGER NOT NULL DEFAULT 1,
    "specialization" TEXT NOT NULL DEFAULT 'Home Blood Sample Collection',
    "previous_work_experience" TEXT NOT NULL DEFAULT '',
    "dmlt_cert_doc_id" UUID,
    "qualification_doc_id" UUID,
    "id_proof_doc_id" UUID,
    "other_doc_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "verification_status" "StaffVerificationStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "lifecycle_stage" "EmployeeLifecycleStage" NOT NULL DEFAULT 'UNDER_REVIEW',
    "rejection_reason" TEXT,
    "role" "DiagnosticEmployeeRole" NOT NULL DEFAULT 'PHLEBOTOMIST',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_suspended" BOOLEAN NOT NULL DEFAULT false,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "joining_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rating" DECIMAL(3,2) NOT NULL DEFAULT 4.9,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "diagnostic_employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic_profiles" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "user_id" UUID NOT NULL,
    "clinic_name" VARCHAR(200) NOT NULL,
    "owner_contact_person" VARCHAR(150) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "address_line_1" TEXT NOT NULL,
    "address_line_2" TEXT,
    "city" VARCHAR(100) NOT NULL,
    "state" VARCHAR(100) NOT NULL,
    "pincode" VARCHAR(12) NOT NULL,
    "google_maps_url" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "photos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "description" TEXT,
    "services_offered_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "home_visit_available" BOOLEAN NOT NULL DEFAULT false,
    "associated_provider_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "clinic_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic_opening_hours" (
    "id" UUID NOT NULL,
    "clinic_profile_id" UUID NOT NULL,
    "day" VARCHAR(16) NOT NULL,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "start_time" VARCHAR(8) NOT NULL DEFAULT '09:00',
    "end_time" VARCHAR(8) NOT NULL DEFAULT '20:00',

    CONSTRAINT "clinic_opening_hours_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customer_profiles_legacy_mongo_id_key" ON "customer_profiles"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_profiles_user_id_key" ON "customer_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_addresses_legacy_mongo_id_key" ON "customer_addresses"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "customer_addresses_customer_profile_id_idx" ON "customer_addresses"("customer_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "provider_profiles_legacy_mongo_id_key" ON "provider_profiles"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "provider_profiles_user_id_key" ON "provider_profiles"("user_id");

-- CreateIndex
CREATE INDEX "provider_profiles_category_id_is_available_is_cash_settleme_idx" ON "provider_profiles"("category_id", "is_available", "is_cash_settlement_overdue");

-- CreateIndex
CREATE INDEX "provider_profiles_gender_is_available_idx" ON "provider_profiles"("gender", "is_available");

-- CreateIndex
CREATE UNIQUE INDEX "provider_working_hours_provider_profile_id_day_key" ON "provider_working_hours"("provider_profile_id", "day");

-- CreateIndex
CREATE INDEX "provider_workplace_experiences_provider_profile_id_idx" ON "provider_workplace_experiences"("provider_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "provider_team_members_legacy_mongo_id_key" ON "provider_team_members"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "provider_team_members_provider_user_id_is_active_idx" ON "provider_team_members"("provider_user_id", "is_active");

-- CreateIndex
CREATE INDEX "provider_team_members_verification_status_idx" ON "provider_team_members"("verification_status");

-- CreateIndex
CREATE UNIQUE INDEX "lab_profiles_legacy_mongo_id_key" ON "lab_profiles"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "lab_profiles_user_id_key" ON "lab_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "lab_opening_hours_lab_profile_id_day_key" ON "lab_opening_hours"("lab_profile_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "lab_custom_pricing_lab_profile_id_service_id_key" ON "lab_custom_pricing"("lab_profile_id", "service_id");

-- CreateIndex
CREATE UNIQUE INDEX "diagnostic_employees_legacy_mongo_id_key" ON "diagnostic_employees"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "diagnostic_employees_user_id_key" ON "diagnostic_employees"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "diagnostic_employees_employee_id_key" ON "diagnostic_employees"("employee_id");

-- CreateIndex
CREATE INDEX "diagnostic_employees_lab_id_is_active_idx" ON "diagnostic_employees"("lab_id", "is_active");

-- CreateIndex
CREATE INDEX "diagnostic_employees_lab_owner_user_id_idx" ON "diagnostic_employees"("lab_owner_user_id");

-- CreateIndex
CREATE INDEX "diagnostic_employees_phone_idx" ON "diagnostic_employees"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "clinic_profiles_legacy_mongo_id_key" ON "clinic_profiles"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "clinic_profiles_user_id_key" ON "clinic_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "clinic_opening_hours_clinic_profile_id_day_key" ON "clinic_opening_hours"("clinic_profile_id", "day");

-- AddForeignKey
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_customer_profile_id_fkey" FOREIGN KEY ("customer_profile_id") REFERENCES "customer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_working_hours" ADD CONSTRAINT "provider_working_hours_provider_profile_id_fkey" FOREIGN KEY ("provider_profile_id") REFERENCES "provider_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_workplace_experiences" ADD CONSTRAINT "provider_workplace_experiences_provider_profile_id_fkey" FOREIGN KEY ("provider_profile_id") REFERENCES "provider_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_team_members" ADD CONSTRAINT "provider_team_members_provider_profile_id_fkey" FOREIGN KEY ("provider_profile_id") REFERENCES "provider_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_opening_hours" ADD CONSTRAINT "lab_opening_hours_lab_profile_id_fkey" FOREIGN KEY ("lab_profile_id") REFERENCES "lab_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_custom_pricing" ADD CONSTRAINT "lab_custom_pricing_lab_profile_id_fkey" FOREIGN KEY ("lab_profile_id") REFERENCES "lab_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "diagnostic_employees" ADD CONSTRAINT "diagnostic_employees_lab_id_fkey" FOREIGN KEY ("lab_id") REFERENCES "lab_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_opening_hours" ADD CONSTRAINT "clinic_opening_hours_clinic_profile_id_fkey" FOREIGN KEY ("clinic_profile_id") REFERENCES "clinic_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

