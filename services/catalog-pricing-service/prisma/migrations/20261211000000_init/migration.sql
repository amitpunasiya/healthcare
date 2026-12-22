-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ServiceMode" AS ENUM ('HOME_VISIT', 'CLINIC_VISIT', 'LAB_VISIT');

-- CreateEnum
CREATE TYPE "EngagementType" AS ENUM ('ONE_TIME', 'REGULAR_RECURRING');

-- CreateEnum
CREATE TYPE "BookingPlan" AS ENUM ('SINGLE', 'WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "VisitChargeType" AS ENUM ('FREE', 'PAID');

-- CreateEnum
CREATE TYPE "CommissionType" AS ENUM ('PERCENTAGE', 'FIXED', 'MANUAL_COMMISSION', 'MANUAL_PROVIDER', 'INDEPENDENT');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENTAGE', 'FIXED');

-- CreateEnum
CREATE TYPE "CouponAllocation" AS ENUM ('CAREPULSE', 'PROVIDER', 'PROPORTIONAL');

-- CreateEnum
CREATE TYPE "PricingAuditTargetType" AS ENUM ('SERVICE', 'CATEGORY', 'COUPON');

-- CreateTable
CREATE TABLE "service_categories" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL,
    "icon_name" VARCHAR(64) NOT NULL DEFAULT 'Activity',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "service_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "services" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "category_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "base_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "original_price" DECIMAL(12,2),
    "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "test_category" VARCHAR(100),
    "visit_charge_type" "VisitChargeType" NOT NULL DEFAULT 'FREE',
    "visit_charge_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "duration_minutes" INTEGER NOT NULL DEFAULT 45,
    "service_modes_supported" "ServiceMode"[],
    "engagement_types_supported" "EngagementType"[] DEFAULT ARRAY['ONE_TIME']::"EngagementType"[],
    "prep_instructions" TEXT,
    "sample_collection_info" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "commission_type" "CommissionType" NOT NULL DEFAULT 'PERCENTAGE',
    "commission_value" DECIMAL(12,2),
    "platform_commission" DECIMAL(12,2),
    "provider_payout" DECIMAL(12,2),
    "pricing_effective_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pricing_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_plan_pricing" (
    "id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "plan" "BookingPlan" NOT NULL,
    "customer_price" DECIMAL(12,2) NOT NULL,
    "platform_commission" DECIMAL(12,2) NOT NULL,
    "provider_payout" DECIMAL(12,2) NOT NULL,
    "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "service_plan_pricing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "global_pricing_rules" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "rule_name" TEXT NOT NULL DEFAULT 'Default Global Rule',
    "default_commission_type" "DiscountType" NOT NULL DEFAULT 'PERCENTAGE',
    "default_commission_value" DECIMAL(12,2) NOT NULL DEFAULT 20,
    "free_visiting_threshold" DECIMAL(12,2) NOT NULL DEFAULT 350,
    "default_visit_charge" DECIMAL(12,2) NOT NULL DEFAULT 30,
    "weekly_discount_pct" DECIMAL(5,2) NOT NULL DEFAULT 5,
    "monthly_discount_pct" DECIMAL(5,2) NOT NULL DEFAULT 8,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_user_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "global_pricing_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "category_pricing_configs" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "category_id" UUID NOT NULL,
    "category_slug" VARCHAR(120) NOT NULL,
    "default_commission_type" "CommissionType" NOT NULL DEFAULT 'PERCENTAGE',
    "default_commission_value" DECIMAL(12,2) NOT NULL DEFAULT 20,
    "default_platform_commission" DECIMAL(12,2),
    "default_provider_payout_share" DECIMAL(12,2),
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "category_pricing_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "category_pricing_plan_defaults" (
    "id" UUID NOT NULL,
    "category_pricing_config_id" UUID NOT NULL,
    "plan" "BookingPlan" NOT NULL,
    "customer_price" DECIMAL(12,2),
    "platform_commission" DECIMAL(12,2),
    "provider_payout" DECIMAL(12,2),
    "commission_type" "CommissionType" NOT NULL DEFAULT 'PERCENTAGE',
    "commission_value" DECIMAL(12,2),
    "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "category_pricing_plan_defaults_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_audit_logs" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "admin_id" UUID,
    "admin_name" TEXT NOT NULL,
    "admin_email" TEXT,
    "target_type" "PricingAuditTargetType" NOT NULL,
    "target_id" VARCHAR(64),
    "target_name" TEXT NOT NULL,
    "category_name" TEXT,
    "old_values" JSONB NOT NULL DEFAULT '{}',
    "new_values" JSONB NOT NULL DEFAULT '{}',
    "reason" TEXT NOT NULL DEFAULT 'Admin updated pricing configuration',
    "version" INTEGER NOT NULL DEFAULT 1,
    "ip_address" VARCHAR(64),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pricing_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupons" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "code" VARCHAR(50) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "discount_type" "DiscountType" NOT NULL DEFAULT 'PERCENTAGE',
    "discount_value" DECIMAL(12,2) NOT NULL,
    "max_discount" DECIMAL(12,2),
    "min_booking_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "start_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiry_date" TIMESTAMPTZ(6),
    "usage_limit" INTEGER NOT NULL DEFAULT 1000,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "per_customer_limit" INTEGER NOT NULL DEFAULT 1,
    "applicable_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "applicable_service_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "applicable_plans" "BookingPlan"[] DEFAULT ARRAY[]::"BookingPlan"[],
    "financial_allocation" "CouponAllocation" NOT NULL DEFAULT 'CAREPULSE',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupon_redemptions" (
    "id" UUID NOT NULL,
    "coupon_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "redeemed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_categories_legacy_mongo_id_key" ON "service_categories"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "service_categories_name_key" ON "service_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "service_categories_slug_key" ON "service_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "services_legacy_mongo_id_key" ON "services"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "services_category_id_is_active_idx" ON "services"("category_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "service_plan_pricing_service_id_plan_key" ON "service_plan_pricing"("service_id", "plan");

-- CreateIndex
CREATE UNIQUE INDEX "global_pricing_rules_legacy_mongo_id_key" ON "global_pricing_rules"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "category_pricing_configs_legacy_mongo_id_key" ON "category_pricing_configs"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "category_pricing_configs_category_id_key" ON "category_pricing_configs"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "category_pricing_configs_category_slug_key" ON "category_pricing_configs"("category_slug");

-- CreateIndex
CREATE UNIQUE INDEX "category_pricing_plan_defaults_category_pricing_config_id_p_key" ON "category_pricing_plan_defaults"("category_pricing_config_id", "plan");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_audit_logs_legacy_mongo_id_key" ON "pricing_audit_logs"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "pricing_audit_logs_target_type_created_at_idx" ON "pricing_audit_logs"("target_type", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "coupons_legacy_mongo_id_key" ON "coupons"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE INDEX "coupon_redemptions_coupon_id_customer_id_idx" ON "coupon_redemptions"("coupon_id", "customer_id");

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "service_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_plan_pricing" ADD CONSTRAINT "service_plan_pricing_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_pricing_configs" ADD CONSTRAINT "category_pricing_configs_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "service_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_pricing_plan_defaults" ADD CONSTRAINT "category_pricing_plan_defaults_category_pricing_config_id_fkey" FOREIGN KEY ("category_pricing_config_id") REFERENCES "category_pricing_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

