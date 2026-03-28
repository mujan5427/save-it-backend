-- CreateEnum
CREATE TYPE "NoteStatus" AS ENUM ('pending', 'completed');

-- AlterTable
ALTER TABLE "notes" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "notes" ALTER COLUMN "status" TYPE "NoteStatus" USING ("status"::"NoteStatus");
ALTER TABLE "notes" ALTER COLUMN "status" SET DEFAULT 'pending'::"NoteStatus";
