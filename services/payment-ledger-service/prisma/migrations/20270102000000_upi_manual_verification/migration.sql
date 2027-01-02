ALTER TABLE "payments"
  ADD COLUMN IF NOT EXISTS "upi_id" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "upi_qr_uri" TEXT,
  ADD COLUMN IF NOT EXISTS "utr_number" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "upi_verification_status" VARCHAR(32) NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "verified_by_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "verified_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "verification_note" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "payments_utr_number_key" ON "payments"("utr_number") WHERE "utr_number" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "payments_upi_verification_status_idx" ON "payments"("upi_verification_status");

CREATE TABLE IF NOT EXISTS "payment_settings" (
  "id" VARCHAR(32) PRIMARY KEY DEFAULT 'default',
  "upi_id" VARCHAR(120) NOT NULL DEFAULT 'vitlojas@upi',
  "merchant_name" VARCHAR(120) NOT NULL DEFAULT 'Vitlojas Healthcare',
  "updated_by_admin_id" UUID,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

INSERT INTO "payment_settings" ("id", "upi_id", "merchant_name")
VALUES ('default', 'vitlojas@upi', 'Vitlojas Healthcare')
ON CONFLICT ("id") DO NOTHING;
