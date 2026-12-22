-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('AADHAAR', 'PAN', 'STUDENT_ID', 'DEGREE', 'EXPERIENCE_CERT', 'LAB_CERT', 'LAB_LICENSE', 'OWNER_AADHAAR', 'OWNER_PAN', 'DMLT_CERT', 'OWNERSHIP_PROOF', 'ADDRESS_PROOF', 'GST_CERT', 'OTHER_DOCUMENT', 'NURSING_DEGREE', 'NURSING_REG', 'PROFILE_PHOTO', 'SELFIE', 'TEAM_PHOTO', 'TEAM_QUALIFICATION', 'TEAM_ID_PROOF');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('NOT_UPLOADED', 'UPLOADED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('ACTIVE', 'SUPERSEDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "MediaAccessAction" AS ENUM ('UPLOAD', 'SIGNED_URL_ISSUED', 'VIEW_INLINE', 'DOWNLOAD', 'ACCESS_DENIED');

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "user_id" UUID,
    "document_type" "DocumentType" NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "s3_bucket" VARCHAR(100) NOT NULL,
    "s3_key" VARCHAR(512) NOT NULL,
    "sha256_checksum" VARCHAR(64),
    "legacy_file_path" TEXT,
    "status" "DocumentStatus" NOT NULL DEFAULT 'UNDER_REVIEW',
    "rejection_reason" TEXT,
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "diagnostic_reports" (
    "id" UUID NOT NULL,
    "legacy_mongo_id" VARCHAR(24),
    "booking_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "lab_id" UUID NOT NULL,
    "lab_owner_user_id" UUID,
    "service_id" UUID,
    "test_name" VARCHAR(200) NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "s3_bucket" VARCHAR(100) NOT NULL,
    "s3_key" VARCHAR(512) NOT NULL,
    "sha256_checksum" VARCHAR(64),
    "legacy_file_path" TEXT,
    "file_type" VARCHAR(100) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "uploaded_by_user_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "ReportStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "previous_report_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "diagnostic_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_correction_history" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "superseded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "superseded_by_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "previous_s3_key" TEXT NOT NULL,
    "previous_file_name" TEXT NOT NULL,

    CONSTRAINT "report_correction_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_access_audit_logs" (
    "id" UUID NOT NULL,
    "resource_type" VARCHAR(32) NOT NULL,
    "resource_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "actor_role" VARCHAR(32),
    "action" "MediaAccessAction" NOT NULL,
    "ip_address" VARCHAR(64),
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_access_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "documents_legacy_mongo_id_key" ON "documents"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "documents_user_id_document_type_idx" ON "documents"("user_id", "document_type");

-- CreateIndex
CREATE INDEX "documents_status_idx" ON "documents"("status");

-- CreateIndex
CREATE UNIQUE INDEX "diagnostic_reports_legacy_mongo_id_key" ON "diagnostic_reports"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "diagnostic_reports_booking_id_idx" ON "diagnostic_reports"("booking_id");

-- CreateIndex
CREATE INDEX "diagnostic_reports_customer_id_status_idx" ON "diagnostic_reports"("customer_id", "status");

-- CreateIndex
CREATE INDEX "diagnostic_reports_lab_id_idx" ON "diagnostic_reports"("lab_id");

-- CreateIndex
CREATE INDEX "report_correction_history_report_id_idx" ON "report_correction_history"("report_id");

-- CreateIndex
CREATE INDEX "media_access_audit_logs_resource_id_created_at_idx" ON "media_access_audit_logs"("resource_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "media_access_audit_logs_actor_user_id_created_at_idx" ON "media_access_audit_logs"("actor_user_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "diagnostic_reports" ADD CONSTRAINT "diagnostic_reports_previous_report_id_fkey" FOREIGN KEY ("previous_report_id") REFERENCES "diagnostic_reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_correction_history" ADD CONSTRAINT "report_correction_history_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "diagnostic_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

