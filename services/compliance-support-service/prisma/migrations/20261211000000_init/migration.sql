-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PolicyAudience" AS ENUM ('PATIENT', 'CUSTOMER', 'PROVIDER', 'LAB', 'ALL');

-- CreateEnum
CREATE TYPE "ComplaintType" AS ENUM ('PROVIDER_COMPLAINT', 'CUSTOMER_COMPLAINT', 'GENERAL_SUPPORT', 'SAFETY_EMERGENCY');

-- CreateEnum
CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'INVESTIGATING', 'RESOLVED', 'REJECTED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ComplaintPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "ChatSender" AS ENUM ('USER', 'BOT');

-- CreateTable
CREATE TABLE "policies" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "audience" "PolicyAudience" NOT NULL,
    "slug" VARCHAR(150) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "category" VARCHAR(64) NOT NULL DEFAULT 'GENERAL',
    "icon" VARCHAR(64) NOT NULL DEFAULT 'file-text',
    "summary" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "bullet_points" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "order" INTEGER NOT NULL DEFAULT 0,
    "version" VARCHAR(32) NOT NULL DEFAULT '1.0',
    "effective_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "requires_reacceptance" BOOLEAN NOT NULL DEFAULT false,
    "updated_by_admin_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policy_acceptances" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "user_id" UUID NOT NULL,
    "role" VARCHAR(32) NOT NULL,
    "audience" "PolicyAudience" NOT NULL,
    "policy_id" UUID NOT NULL,
    "policy_slug" VARCHAR(150) NOT NULL,
    "policy_version" VARCHAR(32) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'ACCEPTED',
    "effective_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accepted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "policy_acceptances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaints" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "complaint_number" VARCHAR(64) NOT NULL,
    "type" "ComplaintType" NOT NULL DEFAULT 'PROVIDER_COMPLAINT',
    "reporter_id" UUID NOT NULL,
    "reporter_role" VARCHAR(32) NOT NULL,
    "reporter_care_pulse_id" VARCHAR(32),
    "reported_user_id" UUID,
    "reported_user_role" VARCHAR(32),
    "reported_user_care_pulse_id" VARCHAR(32),
    "booking_id" UUID,
    "category" VARCHAR(120) NOT NULL,
    "subject" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL,
    "attachments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
    "priority" "ComplaintPriority" NOT NULL DEFAULT 'MEDIUM',
    "admin_notes" TEXT NOT NULL DEFAULT '',
    "resolution_notes" TEXT NOT NULL DEFAULT '',
    "assigned_admin_id" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "resolved_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "complaints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_chat_sessions" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "user_id" UUID NOT NULL,
    "user_role" VARCHAR(32) NOT NULL,
    "title" VARCHAR(200) NOT NULL DEFAULT 'New Support Chat',
    "last_message_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "support_chat_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_chat_messages" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "sender" "ChatSender" NOT NULL,
    "text" TEXT NOT NULL,
    "actions" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "policies_legacy_mongo_id_key" ON "policies"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "policies_audience_is_active_order_idx" ON "policies"("audience", "is_active", "order");

-- CreateIndex
CREATE UNIQUE INDEX "policies_audience_slug_key" ON "policies"("audience", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "policy_acceptances_legacy_mongo_id_key" ON "policy_acceptances"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "policy_acceptances_user_id_audience_accepted_at_idx" ON "policy_acceptances"("user_id", "audience", "accepted_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "policy_acceptances_user_id_policy_id_policy_version_key" ON "policy_acceptances"("user_id", "policy_id", "policy_version");

-- CreateIndex
CREATE UNIQUE INDEX "complaints_legacy_mongo_id_key" ON "complaints"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "complaints_complaint_number_key" ON "complaints"("complaint_number");

-- CreateIndex
CREATE INDEX "complaints_reporter_id_created_at_idx" ON "complaints"("reporter_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "complaints_status_priority_created_at_idx" ON "complaints"("status", "priority", "created_at" DESC);

-- CreateIndex
CREATE INDEX "complaints_booking_id_idx" ON "complaints"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "support_chat_sessions_legacy_mongo_id_key" ON "support_chat_sessions"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "support_chat_sessions_user_id_last_message_at_idx" ON "support_chat_sessions"("user_id", "last_message_at" DESC);

-- CreateIndex
CREATE INDEX "support_chat_messages_session_id_created_at_idx" ON "support_chat_messages"("session_id", "created_at");

-- AddForeignKey
ALTER TABLE "policy_acceptances" ADD CONSTRAINT "policy_acceptances_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_chat_messages" ADD CONSTRAINT "support_chat_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "support_chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

