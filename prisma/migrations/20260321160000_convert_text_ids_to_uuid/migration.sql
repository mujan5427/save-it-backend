-- Convert primary/foreign key columns from TEXT to UUID.
-- IMPORTANT: run in maintenance window; ALTER COLUMN TYPE acquires strong locks.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Drop FKs before changing referenced/referencing column types.
ALTER TABLE "user_bookmarks"
  DROP CONSTRAINT IF EXISTS "user_bookmarks_url_id_fkey";

ALTER TABLE "user_bookmarks"
  DROP CONSTRAINT IF EXISTS "user_bookmarks_category_id_fkey";

-- Convert PK columns.
ALTER TABLE "categories"
  ALTER COLUMN "id" TYPE UUID USING "id"::uuid;

ALTER TABLE "urls"
  ALTER COLUMN "id" TYPE UUID USING "id"::uuid;

ALTER TABLE "user_bookmarks"
  ALTER COLUMN "id" TYPE UUID USING "id"::uuid;

-- Convert FK columns.
ALTER TABLE "user_bookmarks"
  ALTER COLUMN "url_id" TYPE UUID USING "url_id"::uuid;

ALTER TABLE "user_bookmarks"
  ALTER COLUMN "category_id" TYPE UUID USING NULLIF("category_id", '')::uuid;

-- Ensure DB-generated UUID defaults for PKs.
ALTER TABLE "categories"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "urls"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "user_bookmarks"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

-- Restore foreign keys with previous referential actions.
ALTER TABLE "user_bookmarks"
  ADD CONSTRAINT "user_bookmarks_url_id_fkey"
  FOREIGN KEY ("url_id") REFERENCES "urls"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_bookmarks"
  ADD CONSTRAINT "user_bookmarks_category_id_fkey"
  FOREIGN KEY ("category_id") REFERENCES "categories"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
