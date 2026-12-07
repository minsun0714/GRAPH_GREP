CREATE TABLE "RequestLimit" (
    "key" TEXT NOT NULL,
    "windowSeconds" INTEGER NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RequestLimit_pkey" PRIMARY KEY ("key", "windowSeconds", "windowStart")
);
CREATE INDEX "RequestLimit_expiresAt_idx" ON "RequestLimit"("expiresAt");
CREATE INDEX "Draft_expiresAt_idx" ON "Draft"("expiresAt");
