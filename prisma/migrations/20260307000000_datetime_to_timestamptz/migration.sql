-- Ensure existing timestamp values are interpreted as UTC when converting to timestamptz.
SET timezone = 'UTC';

-- AlterTable: categories.createdAt
ALTER TABLE "categories" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';

-- AlterTable: urls.createdAt, urls.updatedAt
ALTER TABLE "urls" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "urls" ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';

-- AlterTable: user_bookmarks.deletedAt, user_bookmarks.createdAt
ALTER TABLE "user_bookmarks" ALTER COLUMN "deletedAt" TYPE TIMESTAMPTZ(3) USING "deletedAt" AT TIME ZONE 'UTC';
ALTER TABLE "user_bookmarks" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
