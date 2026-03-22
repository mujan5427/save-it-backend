-- Scope categories to individual creators (tenant boundary).
-- Existing global categories are marked as legacy owner ''.
ALTER TABLE "categories"
  ADD COLUMN IF NOT EXISTS "creator_email" TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "categories_creator_email_idx"
  ON "categories"("creator_email");
