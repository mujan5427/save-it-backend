-- AlterTable: add optional category_id to user_bookmarks (FK to categories, ON DELETE SET NULL).
-- Idempotent: safe to re-run after a failed migration (e.g. P3009).
-- Use TEXT to match categories.id (Prisma String → text in PostgreSQL).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'user_bookmarks' AND column_name = 'category_id') THEN
    ALTER TABLE "user_bookmarks" ALTER COLUMN "category_id" TYPE TEXT USING category_id::text;
  ELSE
    ALTER TABLE "user_bookmarks" ADD COLUMN "category_id" TEXT;
  END IF;
END $$;

-- AddForeignKey (only if constraint does not exist)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_bookmarks_category_id_fkey'
  ) THEN
    ALTER TABLE "user_bookmarks"
      ADD CONSTRAINT "user_bookmarks_category_id_fkey"
      FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
