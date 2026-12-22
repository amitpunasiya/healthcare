-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "BookingSource" AS ENUM ('ONLINE', 'MANUAL');

-- CreateEnum
CREATE TYPE "ServiceMode" AS ENUM ('HOME_VISIT', 'CLINIC_VISIT', 'LAB_VISIT');

-- CreateEnum
CREATE TYPE "EngagementType" AS ENUM ('ONE_TIME', 'REGULAR_RECURRING');

-- CreateEnum
CREATE TYPE "BookingPlan" AS ENUM ('SINGLE', 'WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED', 'ASSIGNED', 'ON_THE_WAY', 'SAMPLE_COLLECTED', 'REPORTS_PENDING', 'REJECTED', 'IN_PROGRESS', 'COMPLETED', 'PAYMENT_PENDING', 'PAID', 'NO_PROVIDER_FOUND', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "ProviderResponseStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AssignmentAction" AS ENUM ('ASSIGNED', 'REASSIGNED', 'ACCEPTED', 'REJECTED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "EmployeeAcceptanceStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PatientType" AS ENUM ('MALE', 'FEMALE', 'CHILD');

-- CreateEnum
CREATE TYPE "BookingFor" AS ENUM ('SELF', 'SOMEONE_ELSE');

-- CreateEnum
CREATE TYPE "PreferredProviderGender" AS ENUM ('MALE', 'FEMALE', 'NO_PREFERENCE');

-- CreateEnum
CREATE TYPE "CancelledByRole" AS ENUM ('CUSTOMER', 'PROVIDER', 'ADMIN');

-- CreateTable
CREATE TABLE "diagnostic_carts" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "customer_id" UUID NOT NULL,
    "lab_id" UUID NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "visiting_charge" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "coupon_code" VARCHAR(50),
    "coupon_discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "diagnostic_carts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "diagnostic_cart_items" (
    "id" UUID NOT NULL,
    "cart_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "service_name" VARCHAR(200),
    "price" DECIMAL(12,2) NOT NULL,
    "original_price" DECIMAL(12,2),
    "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "test_category" VARCHAR(100),

    CONSTRAINT "diagnostic_cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "booking_number" VARCHAR(64) NOT NULL,
    "booking_source" "BookingSource" NOT NULL,
    "created_by_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "customer_care_pulse_id" VARCHAR(32),
    "customer_details" JSONB NOT NULL,
    "provider_id" UUID,
    "provider_care_pulse_id" VARCHAR(32),
    "provider_photo_snapshot" TEXT,
    "assigned_provider_id" UUID,
    "clinic_id" UUID,
    "lab_id" UUID,
    "lab_owner_user_id" UUID,
    "service_category_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "service_mode" "ServiceMode" NOT NULL,
    "engagement_type" "EngagementType" NOT NULL DEFAULT 'ONE_TIME',
    "assigned_employee_id" UUID,
    "assigned_employee_details" JSONB,
    "assigned_team_member_id" UUID,
    "assigned_professional" JSONB,
    "employee_acceptance_status" "EmployeeAcceptanceStatus",
    "sample_collection_status" VARCHAR(64) DEFAULT 'PENDING',
    "digital_reports_snapshot" JSONB NOT NULL DEFAULT '[]',
    "booking_for" "BookingFor",
    "patient_type" "PatientType",
    "preferred_provider_gender" "PreferredProviderGender",
    "booking_plan" "BookingPlan" NOT NULL DEFAULT 'SINGLE',
    "plan_type" "BookingPlan" NOT NULL DEFAULT 'SINGLE',
    "pricing_rules" JSONB,
    "is_recurring_parent" BOOLEAN NOT NULL DEFAULT false,
    "parent_booking_id" UUID,
    "plan_status" "PlanStatus",
    "recurring_config" JSONB,
    "service_address" JSONB,
    "booking_date" VARCHAR(16) NOT NULL,
    "start_time" VARCHAR(8) NOT NULL,
    "end_time" VARCHAR(8) NOT NULL,
    "base_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "home_collection_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "visit_charges" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "visit_charge_type" VARCHAR(16) NOT NULL DEFAULT 'FREE',
    "discount_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "per_visit_price" DECIMAL(12,2),
    "scheduled_visits_count" INTEGER NOT NULL DEFAULT 1,
    "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "platform_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "platform_commission" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "provider_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "commission_type" VARCHAR(32) NOT NULL DEFAULT 'PERCENTAGE',
    "commission_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "commission_fixed_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "coupon_code" VARCHAR(50),
    "coupon_discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "coupon_allocation" VARCHAR(24) DEFAULT 'CAREPULSE',
    "pricing_version" INTEGER NOT NULL DEFAULT 1,
    "rescheduled_from" JSONB,
    "nearby_provider_count" INTEGER NOT NULL DEFAULT 0,
    "service_otp" VARCHAR(12),
    "service_otp_hash" TEXT,
    "provider_arrived_at" TIMESTAMPTZ(6),
    "service_started_at" TIMESTAMPTZ(6),
    "service_completed_at" TIMESTAMPTZ(6),
    "policy_snapshot" JSONB,
    "payment_status" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    "gateway_order_id" VARCHAR(128),
    "gateway_payment_id" VARCHAR(128),
    "paid_at" TIMESTAMPTZ(6),
    "status" "BookingStatus" NOT NULL DEFAULT 'REQUESTED',
    "has_review" BOOLEAN NOT NULL DEFAULT false,
    "review_id" UUID,
    "rebooked_from_booking_id" UUID,
    "rejected_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "rejected_by" UUID,
    "cancellation_reason" TEXT,
    "cancelled_at" TIMESTAMPTZ(6),
    "cancelled_by" UUID,
    "cancelled_by_role" "CancelledByRole",
    "push_notification_dispatched_at" TIMESTAMPTZ(6),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_items" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "service_name" VARCHAR(200),
    "price" DECIMAL(12,2) NOT NULL,
    "original_price" DECIMAL(12,2),
    "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "test_category" VARCHAR(100),

    CONSTRAINT "booking_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_provider_responses" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "status" "ProviderResponseStatus" NOT NULL DEFAULT 'PENDING',
    "responded_at" TIMESTAMPTZ(6),
    "distance" DOUBLE PRECISION,
    "rejection_reason" TEXT,

    CONSTRAINT "booking_provider_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_status_history" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "status" "BookingStatus" NOT NULL,
    "changed_by" UUID NOT NULL,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,

    CONSTRAINT "booking_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_assignment_history" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "employee_id" UUID,
    "employee_code" VARCHAR(32),
    "employee_name" VARCHAR(150),
    "action" "AssignmentAction" NOT NULL,
    "actor_user_id" UUID,
    "reason" TEXT,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_assignment_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_live_tracking" (
    "booking_id" UUID NOT NULL,
    "provider_latitude" DOUBLE PRECISION,
    "provider_longitude" DOUBLE PRECISION,
    "provider_accuracy" DOUBLE PRECISION,
    "provider_heading" DOUBLE PRECISION,
    "provider_speed" DOUBLE PRECISION,
    "provider_updated_at" TIMESTAMPTZ(6),
    "customer_latitude" DOUBLE PRECISION,
    "customer_longitude" DOUBLE PRECISION,
    "customer_accuracy" DOUBLE PRECISION,
    "customer_updated_at" TIMESTAMPTZ(6),
    "distance_meters" DOUBLE PRECISION,
    "distance_formatted" VARCHAR(64),
    "is_sharing_active" BOOLEAN NOT NULL DEFAULT false,
    "last_active_at" TIMESTAMPTZ(6),

    CONSTRAINT "booking_live_tracking_pkey" PRIMARY KEY ("booking_id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "booking_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "service_category_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" VARCHAR(1000),
    "customer_name" VARCHAR(150) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "aggregate_id" VARCHAR(64) NOT NULL,
    "payload" JSONB NOT NULL,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "diagnostic_carts_legacy_mongo_id_key" ON "diagnostic_carts"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "diagnostic_carts_customer_id_key" ON "diagnostic_carts"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "diagnostic_cart_items_cart_id_service_id_key" ON "diagnostic_cart_items"("cart_id", "service_id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_legacy_mongo_id_key" ON "bookings"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_booking_number_key" ON "bookings"("booking_number");

-- CreateIndex
CREATE INDEX "bookings_customer_id_created_at_idx" ON "bookings"("customer_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "bookings_provider_id_booking_date_start_time_idx" ON "bookings"("provider_id", "booking_date", "start_time");

-- CreateIndex
CREATE INDEX "bookings_provider_id_booking_date_status_idx" ON "bookings"("provider_id", "booking_date", "status");

-- CreateIndex
CREATE INDEX "bookings_assigned_provider_id_booking_date_status_idx" ON "bookings"("assigned_provider_id", "booking_date", "status");

-- CreateIndex
CREATE INDEX "bookings_clinic_id_booking_date_start_time_idx" ON "bookings"("clinic_id", "booking_date", "start_time");

-- CreateIndex
CREATE INDEX "bookings_lab_id_booking_date_start_time_idx" ON "bookings"("lab_id", "booking_date", "start_time");

-- CreateIndex
CREATE INDEX "bookings_assigned_employee_id_booking_date_idx" ON "bookings"("assigned_employee_id", "booking_date");

-- CreateIndex
CREATE INDEX "bookings_status_booking_date_idx" ON "bookings"("status", "booking_date");

-- CreateIndex
CREATE INDEX "booking_items_booking_id_idx" ON "booking_items"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_provider_responses_booking_id_provider_id_key" ON "booking_provider_responses"("booking_id", "provider_id");

-- CreateIndex
CREATE INDEX "booking_status_history_booking_id_timestamp_idx" ON "booking_status_history"("booking_id", "timestamp");

-- CreateIndex
CREATE INDEX "booking_assignment_history_booking_id_timestamp_idx" ON "booking_assignment_history"("booking_id", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_legacy_mongo_id_key" ON "reviews"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_booking_id_key" ON "reviews"("booking_id");

-- CreateIndex
CREATE INDEX "reviews_provider_id_created_at_idx" ON "reviews"("provider_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "reviews_customer_id_idx" ON "reviews"("customer_id");

-- CreateIndex
CREATE INDEX "outbox_events_published_at_created_at_idx" ON "outbox_events"("published_at", "created_at");

-- AddForeignKey
ALTER TABLE "diagnostic_cart_items" ADD CONSTRAINT "diagnostic_cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "diagnostic_carts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_parent_booking_id_fkey" FOREIGN KEY ("parent_booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_provider_responses" ADD CONSTRAINT "booking_provider_responses_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_assignment_history" ADD CONSTRAINT "booking_assignment_history_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_live_tracking" ADD CONSTRAINT "booking_live_tracking_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

