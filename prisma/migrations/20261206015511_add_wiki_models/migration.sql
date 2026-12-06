-- CreateTable
CREATE TABLE "Wiki" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "conceptId" TEXT NOT NULL,
    "aiModelVersion" TEXT NOT NULL DEFAULT '',
    "promptVersion" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wiki_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WikiSection" (
    "id" TEXT NOT NULL,
    "wikiId" TEXT NOT NULL,
    "stableKey" TEXT NOT NULL,
    "heading" VARCHAR(200) NOT NULL,
    "content" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WikiSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WikiSectionSource" (
    "id" TEXT NOT NULL,
    "wikiSectionId" TEXT NOT NULL,
    "sessionId" TEXT,
    "messageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WikiSectionSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WikiSource" (
    "id" TEXT NOT NULL,
    "wikiId" TEXT NOT NULL,
    "sessionId" TEXT,
    "messageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WikiSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WikiJob" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "conceptId" TEXT NOT NULL,
    "sessionId" TEXT,
    "wikiId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "result" TEXT,
    "errorCode" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WikiJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Wiki_conceptId_key" ON "Wiki"("conceptId");

-- CreateIndex
CREATE INDEX "Wiki_userId_updatedAt_id_idx" ON "Wiki"("userId", "updatedAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "WikiSection_wikiId_order_idx" ON "WikiSection"("wikiId", "order" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "WikiSection_wikiId_stableKey_key" ON "WikiSection"("wikiId", "stableKey");

-- CreateIndex
CREATE INDEX "WikiSectionSource_wikiSectionId_idx" ON "WikiSectionSource"("wikiSectionId");

-- CreateIndex
CREATE INDEX "WikiSectionSource_sessionId_idx" ON "WikiSectionSource"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "WikiSectionSource_wikiSectionId_sessionId_messageId_key" ON "WikiSectionSource"("wikiSectionId", "sessionId", "messageId");

-- CreateIndex
CREATE INDEX "WikiSource_wikiId_idx" ON "WikiSource"("wikiId");

-- CreateIndex
CREATE UNIQUE INDEX "WikiSource_wikiId_sessionId_key" ON "WikiSource"("wikiId", "sessionId");

-- CreateIndex
CREATE INDEX "WikiJob_userId_conceptId_status_idx" ON "WikiJob"("userId", "conceptId", "status");

-- CreateIndex
CREATE INDEX "WikiJob_userId_idx" ON "WikiJob"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "WikiJob_userId_idempotencyKey_key" ON "WikiJob"("userId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "Wiki" ADD CONSTRAINT "Wiki_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Wiki" ADD CONSTRAINT "Wiki_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "Concept"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiSection" ADD CONSTRAINT "WikiSection_wikiId_fkey" FOREIGN KEY ("wikiId") REFERENCES "Wiki"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiSectionSource" ADD CONSTRAINT "WikiSectionSource_wikiSectionId_fkey" FOREIGN KEY ("wikiSectionId") REFERENCES "WikiSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiSectionSource" ADD CONSTRAINT "WikiSectionSource_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "LearningSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiSectionSource" ADD CONSTRAINT "WikiSectionSource_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiSource" ADD CONSTRAINT "WikiSource_wikiId_fkey" FOREIGN KEY ("wikiId") REFERENCES "Wiki"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiSource" ADD CONSTRAINT "WikiSource_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "LearningSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiSource" ADD CONSTRAINT "WikiSource_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiJob" ADD CONSTRAINT "WikiJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiJob" ADD CONSTRAINT "WikiJob_conceptId_fkey" FOREIGN KEY ("conceptId") REFERENCES "Concept"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiJob" ADD CONSTRAINT "WikiJob_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "LearningSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WikiJob" ADD CONSTRAINT "WikiJob_wikiId_fkey" FOREIGN KEY ("wikiId") REFERENCES "Wiki"("id") ON DELETE SET NULL ON UPDATE CASCADE;
