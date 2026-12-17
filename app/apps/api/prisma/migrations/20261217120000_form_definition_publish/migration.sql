-- Dynamic forms: draft/published lifecycle for form definitions.
-- AlterTable
ALTER TABLE "form_definitions"
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'Draft',
  ADD COLUMN IF NOT EXISTS "published_at" TIMESTAMPTZ(6);
