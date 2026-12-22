-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('RAZORPAY', 'CREDIT_CARD', 'DEBIT_CARD', 'NET_BANKING', 'UPI', 'WALLET', 'CASH', 'CASH_OFFLINE', 'BANK_TRANSFER');

-- CreateEnum
CREATE TYPE "PaymentSource" AS ENUM ('ONLINE', 'MANUAL');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'PROCESSED', 'FAILED');

-- CreateEnum
CREATE TYPE "RefundInitiator" AS ENUM ('CUSTOMER', 'PROVIDER', 'CLINIC', 'LAB', 'ADMIN');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('PENDING', 'SETTLED');

-- CreateEnum
CREATE TYPE "PlatformSettlementStatus" AS ENUM ('DUE', 'OVERDUE', 'SUBMITTED', 'VERIFIED', 'PAID', 'DISPUTED', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "EntityRole" AS ENUM ('PROVIDER', 'CLINIC', 'LAB');

-- CreateEnum
CREATE TYPE "BookingPlan" AS ENUM ('SINGLE', 'WEEKLY', 'MONTHLY');

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "booking_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "provider_id" UUID,
    "clinic_id" UUID,
    "lab_id" UUID,
    "gateway_order_id" VARCHAR(128),
    "gateway_payment_id" VARCHAR(128),
    "gateway_signature" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "payment_method" "PaymentMethod" NOT NULL DEFAULT 'RAZORPAY',
    "payment_source" "PaymentSource" NOT NULL DEFAULT 'ONLINE',
    "paid_at" TIMESTAMPTZ(6),
    "failure_reason" TEXT,
    "base_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "home_collection_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "platform_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "platform_commission" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "provider_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "commission_type" VARCHAR(32) NOT NULL DEFAULT 'PERCENTAGE',
    "commission_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "commission_fixed_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "discount_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "raw_webhook_events" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "refund_id" VARCHAR(64) NOT NULL,
    "booking_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT NOT NULL,
    "initiated_by" "RefundInitiator" NOT NULL,
    "initiated_by_user_id" UUID NOT NULL,
    "gateway_refund_id" VARCHAR(128),
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlements" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "settlement_id" VARCHAR(64) NOT NULL,
    "booking_id" UUID NOT NULL,
    "payment_id" UUID,
    "entity_role" "EntityRole" NOT NULL,
    "entity_user_id" UUID NOT NULL,
    "gross_amount" DECIMAL(12,2) NOT NULL,
    "platform_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "platform_commission" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "net_earning" DECIMAL(12,2) NOT NULL,
    "provider_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "commission_type" VARCHAR(32) NOT NULL DEFAULT 'PERCENTAGE',
    "commission_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "commission_fixed_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "category_name" VARCHAR(120),
    "category_slug" VARCHAR(120),
    "booking_plan" "BookingPlan" NOT NULL DEFAULT 'SINGLE',
    "per_visit_amount" DECIMAL(12,2),
    "per_visit_commission" DECIMAL(12,2),
    "per_visit_provider_earning" DECIMAL(12,2),
    "payment_method" "PaymentMethod" NOT NULL DEFAULT 'RAZORPAY',
    "cash_collected_by_provider" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "platform_payable_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "platform_settlement_status" "PlatformSettlementStatus" NOT NULL DEFAULT 'NOT_APPLICABLE',
    "cash_recorded_at" TIMESTAMPTZ(6),
    "payment_deadline" TIMESTAMPTZ(6),
    "platform_payment_txn_id" VARCHAR(128),
    "paid_to_platform_at" TIMESTAMPTZ(6),
    "verified_by_admin_id" UUID,
    "verified_at" TIMESTAMPTZ(6),
    "platform_order_id" VARCHAR(128),
    "platform_order_amount" DECIMAL(12,2),
    "platform_order_currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "status" "SettlementStatus" NOT NULL DEFAULT 'PENDING',
    "settled_at" TIMESTAMPTZ(6),
    "settlement_reference" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cancellation_policies" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "policy_name" TEXT NOT NULL DEFAULT 'Standard Healthcare Policy',
    "full_refund_hours_before" INTEGER NOT NULL DEFAULT 24,
    "partial_refund_hours_before" INTEGER NOT NULL DEFAULT 12,
    "partial_refund_percentage" INTEGER NOT NULL DEFAULT 80,
    "late_cancellation_percentage" INTEGER NOT NULL DEFAULT 50,
    "provider_cancellation_refund_percentage" INTEGER NOT NULL DEFAULT 100,
    "is_default" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "cancellation_policies_pkey" PRIMARY KEY ("id")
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
CREATE UNIQUE INDEX "payments_legacy_mongo_id_key" ON "payments"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "payments_booking_id_idx" ON "payments"("booking_id");

-- CreateIndex
CREATE INDEX "payments_customer_id_status_idx" ON "payments"("customer_id", "status");

-- CreateIndex
CREATE INDEX "payments_gateway_order_id_gateway_payment_id_idx" ON "payments"("gateway_order_id", "gateway_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_legacy_mongo_id_key" ON "refunds"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_refund_id_key" ON "refunds"("refund_id");

-- CreateIndex
CREATE INDEX "refunds_booking_id_idx" ON "refunds"("booking_id");

-- CreateIndex
CREATE INDEX "refunds_customer_id_idx" ON "refunds"("customer_id");

-- CreateIndex
CREATE INDEX "refunds_status_idx" ON "refunds"("status");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_legacy_mongo_id_key" ON "settlements"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_settlement_id_key" ON "settlements"("settlement_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_booking_id_key" ON "settlements"("booking_id");

-- CreateIndex
CREATE INDEX "settlements_entity_user_id_status_idx" ON "settlements"("entity_user_id", "status");

-- CreateIndex
CREATE INDEX "settlements_entity_user_id_platform_settlement_status_idx" ON "settlements"("entity_user_id", "platform_settlement_status");

-- CreateIndex
CREATE INDEX "settlements_platform_settlement_status_payment_deadline_idx" ON "settlements"("platform_settlement_status", "payment_deadline");

-- CreateIndex
CREATE INDEX "settlements_platform_payment_txn_id_idx" ON "settlements"("platform_payment_txn_id");

-- CreateIndex
CREATE UNIQUE INDEX "cancellation_policies_legacy_mongo_id_key" ON "cancellation_policies"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "outbox_events_published_at_created_at_idx" ON "outbox_events"("published_at", "created_at");

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

