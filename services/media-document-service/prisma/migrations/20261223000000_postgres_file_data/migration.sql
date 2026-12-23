-- Additive PostgreSQL binary storage columns for server-local media storage (MEDIA_STORAGE_MODE=postgres)
ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "file_data" BYTEA;
ALTER TABLE "diagnostic_reports" ADD COLUMN IF NOT EXISTS "file_data" BYTEA;
