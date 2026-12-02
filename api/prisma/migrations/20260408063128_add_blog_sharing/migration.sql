-- CreateEnum
CREATE TYPE "BlogShareStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DISMISSED');

-- CreateTable
CREATE TABLE "BlogShare" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "receiverId" TEXT NOT NULL,
    "blogId" TEXT NOT NULL,
    "message" TEXT,
    "status" "BlogShareStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlogShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BlogShare_receiverId_status_idx" ON "BlogShare"("receiverId", "status");

-- CreateIndex
CREATE INDEX "BlogShare_senderId_idx" ON "BlogShare"("senderId");

-- CreateIndex
CREATE UNIQUE INDEX "BlogShare_senderId_receiverId_blogId_key" ON "BlogShare"("senderId", "receiverId", "blogId");

-- AddForeignKey
ALTER TABLE "BlogShare" ADD CONSTRAINT "BlogShare_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlogShare" ADD CONSTRAINT "BlogShare_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlogShare" ADD CONSTRAINT "BlogShare_blogId_fkey" FOREIGN KEY ("blogId") REFERENCES "Blog"("id") ON DELETE CASCADE ON UPDATE CASCADE;
