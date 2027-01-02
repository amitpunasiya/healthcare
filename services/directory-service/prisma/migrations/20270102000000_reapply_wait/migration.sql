ALTER TABLE "directory_user_refs"
  ADD COLUMN IF NOT EXISTS "reapply_wait_days" INTEGER,
  ADD COLUMN IF NOT EXISTS "reapply_after" TIMESTAMPTZ(6);
