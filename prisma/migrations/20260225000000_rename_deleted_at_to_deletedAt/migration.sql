-- Rename column to match Prisma field name (camelCase).
-- Prisma expects "deletedAt" when the schema field has no @map.
ALTER TABLE "user_bookmarks" RENAME COLUMN "deleted_at" TO "deletedAt";
