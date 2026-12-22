-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CUSTOMER', 'PROVIDER', 'CLINIC', 'LAB', 'LAB_EMPLOYEE', 'ADMIN');

-- CreateEnum
CREATE TYPE "PushTokenType" AS ENUM ('FCM', 'EXPO');

-- CreateEnum
CREATE TYPE "DevicePlatform" AS ENUM ('android', 'ios', 'web');

-- CreateEnum
CREATE TYPE "BroadcastAudience" AS ENUM ('PATIENTS', 'PROVIDERS');

-- CreateEnum
CREATE TYPE "BroadcastSelectionType" AS ENUM ('ALL', 'CATEGORY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "BroadcastDeliveryStatus" AS ENUM ('QUEUED', 'SENT', 'PARTIALLY_FAILED', 'FAILED');

-- CreateEnum
CREATE TYPE "DeliveryChannel" AS ENUM ('IN_APP', 'SOCKET', 'EXPO_PUSH', 'FCM_PUSH', 'BLACKSMS', 'AMAZON_SES');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'SKIPPED', 'FAILED');

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "user_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "message" TEXT NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "booking_id" UUID,
    "action_label" VARCHAR(64),
    "action_url" VARCHAR(255),
    "broadcast_id" UUID,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_tokens" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "user_id" UUID NOT NULL,
    "role" "UserRole" NOT NULL,
    "token" VARCHAR(512) NOT NULL,
    "token_type" "PushTokenType" NOT NULL DEFAULT 'FCM',
    "platform" "DevicePlatform" NOT NULL DEFAULT 'android',
    "device_name" VARCHAR(150) NOT NULL DEFAULT '',
    "app_version" VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_used_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "device_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_broadcasts" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "title" VARCHAR(120) NOT NULL,
    "message" VARCHAR(600) NOT NULL,
    "action_label" VARCHAR(50),
    "action_url" VARCHAR(150),
    "target_audience" "BroadcastAudience" NOT NULL,
    "selection_type" "BroadcastSelectionType" NOT NULL DEFAULT 'ALL',
    "category_slug" VARCHAR(120),
    "category_name" VARCHAR(120),
    "recipient_count" INTEGER NOT NULL DEFAULT 0,
    "successful_sends" INTEGER NOT NULL DEFAULT 0,
    "failed_sends" INTEGER NOT NULL DEFAULT 0,
    "delivery_status" "BroadcastDeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "channels_summary" JSONB NOT NULL DEFAULT '{}',
    "created_by_admin_id" UUID NOT NULL,
    "created_by_name" TEXT NOT NULL DEFAULT 'Admin',
    "created_by_email" TEXT NOT NULL DEFAULT '',
    "idempotency_key" VARCHAR(128),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "admin_broadcasts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_broadcast_recipients" (
    "id" UUID NOT NULL,
    "broadcast_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'User',
    "care_pulse_id" VARCHAR(32),
    "role" VARCHAR(32) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'DELIVERED',
    "error" TEXT,

    CONSTRAINT "admin_broadcast_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_delivery_logs" (
    "id" UUID NOT NULL,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "user_id" UUID,
    "recipient" VARCHAR(255) NOT NULL,
    "channel" "DeliveryChannel" NOT NULL,
    "provider_name" VARCHAR(64) NOT NULL,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "provider_msg_id" VARCHAR(128),
    "error_message" TEXT,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "sent_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "notification_delivery_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notifications_legacy_mongo_id_key" ON "notifications"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_created_at_idx" ON "notifications"("user_id", "read", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notifications_broadcast_id_idx" ON "notifications"("broadcast_id");

-- CreateIndex
CREATE UNIQUE INDEX "device_tokens_legacy_mongo_id_key" ON "device_tokens"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "device_tokens_token_key" ON "device_tokens"("token");

-- CreateIndex
CREATE INDEX "device_tokens_user_id_is_active_idx" ON "device_tokens"("user_id", "is_active");

-- CreateIndex
CREATE INDEX "device_tokens_role_is_active_idx" ON "device_tokens"("role", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "admin_broadcasts_legacy_mongo_id_key" ON "admin_broadcasts"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "admin_broadcasts_idempotency_key_key" ON "admin_broadcasts"("idempotency_key");

-- CreateIndex
CREATE INDEX "admin_broadcasts_created_at_idx" ON "admin_broadcasts"("created_at" DESC);

-- CreateIndex
CREATE INDEX "admin_broadcast_recipients_broadcast_id_idx" ON "admin_broadcast_recipients"("broadcast_id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_delivery_logs_idempotency_key_key" ON "notification_delivery_logs"("idempotency_key");

-- CreateIndex
CREATE INDEX "notification_delivery_logs_channel_status_created_at_idx" ON "notification_delivery_logs"("channel", "status", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_broadcast_id_fkey" FOREIGN KEY ("broadcast_id") REFERENCES "admin_broadcasts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_broadcast_recipients" ADD CONSTRAINT "admin_broadcast_recipients_broadcast_id_fkey" FOREIGN KEY ("broadcast_id") REFERENCES "admin_broadcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

