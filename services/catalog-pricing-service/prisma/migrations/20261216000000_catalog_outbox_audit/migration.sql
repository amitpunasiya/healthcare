-- AlterEnum
ALTER TYPE "PricingAuditTargetType" ADD VALUE IF NOT EXISTS 'GLOBAL_RULE';

-- AlterTable
ALTER TABLE "pricing_audit_logs" ADD COLUMN IF NOT EXISTS "action" VARCHAR(64) NOT NULL DEFAULT 'UPDATE';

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
CREATE INDEX "outbox_events_published_at_created_at_idx" ON "outbox_events"("published_at", "created_at");
