ALTER TABLE "Post" ADD COLUMN "publishedAt" TIMESTAMP(3);
UPDATE "Post" SET "publishedAt" = "createdAt";
CREATE INDEX "Post_status_publishedAt_idx" ON "Post"("status", "publishedAt");
