-- CreateEnum
CREATE TYPE "OgStatus" AS ENUM ('pending', 'processing', 'done', 'error');

-- AlterTable
ALTER TABLE "bookmarks" ADD COLUMN "og_status" "OgStatus" NOT NULL DEFAULT 'pending';
