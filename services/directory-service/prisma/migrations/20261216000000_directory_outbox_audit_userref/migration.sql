-- CreateTable
CREATE TABLE "directory_user_refs" (
    "user_id" UUID NOT NULL,
    "care_pulse_id" VARCHAR(32),
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(20),
    "role" VARCHAR(32) NOT NULL,
    "verification_status" VARCHAR(32) NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "rejection_reason" TEXT,
    "is_phone_verified" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_blocked" BOOLEAN NOT NULL DEFAULT false,
    "blocked_at" TIMESTAMPTZ(6),
    "blocked_reason" TEXT,
    "referral_code" VARCHAR(32),
    "referred_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "directory_user_refs_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "directory_audit_logs" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "actor_role" VARCHAR(32) NOT NULL,
    "action" VARCHAR(64) NOT NULL,
    "target_type" VARCHAR(64) NOT NULL,
    "target_id" VARCHAR(64) NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "ip_address" VARCHAR(64),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "directory_audit_logs_pkey" PRIMARY KEY ("id")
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
CREATE UNIQUE INDEX "directory_user_refs_care_pulse_id_key" ON "directory_user_refs"("care_pulse_id");

-- CreateIndex
CREATE INDEX "directory_user_refs_role_verification_status_is_active_is_b_idx" ON "directory_user_refs"("role", "verification_status", "is_active", "is_blocked");

-- CreateIndex
CREATE INDEX "directory_user_refs_phone_idx" ON "directory_user_refs"("phone");

-- CreateIndex
CREATE INDEX "directory_audit_logs_target_type_target_id_created_at_idx" ON "directory_audit_logs"("target_type", "target_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "directory_audit_logs_actor_user_id_created_at_idx" ON "directory_audit_logs"("actor_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "outbox_events_published_at_created_at_idx" ON "outbox_events"("published_at", "created_at");
