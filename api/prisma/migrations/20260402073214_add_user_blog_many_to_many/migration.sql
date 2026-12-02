-- CreateTable: UserBlog join table for many-to-many User <-> Blog
CREATE TABLE "UserBlog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "blogId" TEXT NOT NULL,
    "customTitle" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserBlog_pkey" PRIMARY KEY ("id")
);

-- Migrate existing data: create UserBlog rows from Blog.userId
INSERT INTO "UserBlog" ("id", "userId", "blogId", "createdAt")
SELECT gen_random_uuid(), "userId", "id", "createdAt"
FROM "Blog"
WHERE "userId" IS NOT NULL;

-- DropForeignKey: remove Blog -> User FK
ALTER TABLE "Blog" DROP CONSTRAINT IF EXISTS "Blog_userId_fkey";

-- DropIndex: remove old userId index on Blog
DROP INDEX IF EXISTS "Blog_userId_idx";

-- AlterTable: remove userId column from Blog
ALTER TABLE "Blog" DROP COLUMN "userId";

-- CreateIndex
CREATE INDEX "UserBlog_userId_idx" ON "UserBlog"("userId");
CREATE INDEX "UserBlog_blogId_idx" ON "UserBlog"("blogId");
CREATE UNIQUE INDEX "UserBlog_userId_blogId_key" ON "UserBlog"("userId", "blogId");

-- AddForeignKey
ALTER TABLE "UserBlog" ADD CONSTRAINT "UserBlog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserBlog" ADD CONSTRAINT "UserBlog_blogId_fkey" FOREIGN KEY ("blogId") REFERENCES "Blog"("id") ON DELETE CASCADE ON UPDATE CASCADE;
