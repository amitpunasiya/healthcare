-- Additive Laboratory Test Reports Management columns, indexes & outbox table
ALTER TABLE "diagnostic_reports"
  ADD COLUMN IF NOT EXISTS "report_title" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "patient_care_pulse_id" VARCHAR(32),
  ADD COLUMN IF NOT EXISTS "patient_name" VARCHAR(150),
  ADD COLUMN IF NOT EXISTS "patient_phone" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "booking_number" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "lab_name" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "delivery_status" VARCHAR(32) NOT NULL DEFAULT 'SENT',
  ADD COLUMN IF NOT EXISTS "delivered_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "viewed_at" TIMESTAMPTZ(6);

CREATE INDEX IF NOT EXISTS "diagnostic_reports_lab_owner_user_id_created_at_idx"
  ON "diagnostic_reports"("lab_owner_user_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "diagnostic_reports_patient_care_pulse_id_idx"
  ON "diagnostic_reports"("patient_care_pulse_id");

CREATE INDEX IF NOT EXISTS "diagnostic_reports_booking_number_idx"
  ON "diagnostic_reports"("booking_number");

CREATE INDEX IF NOT EXISTS "diagnostic_reports_viewed_at_idx"
  ON "diagnostic_reports"("viewed_at");

CREATE TABLE IF NOT EXISTS "outbox_events" (
  "id" UUID NOT NULL,
  "event_type" VARCHAR(100) NOT NULL,
  "aggregate_id" VARCHAR(64) NOT NULL,
  "payload" JSONB NOT NULL,
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "outbox_events_published_at_created_at_idx"
  ON "outbox_events"("published_at", "created_at");
