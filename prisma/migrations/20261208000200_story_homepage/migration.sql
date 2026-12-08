BEGIN;

-- CreateTable
CREATE TABLE "HomeSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "relationshipStart" DATE,
    "counterPublic" BOOLEAN NOT NULL DEFAULT false,
    "copy" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HomeSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "providerId" TEXT,
    "uploadedById" TEXT NOT NULL,
    "format" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "bytes" INTEGER,
    "readyAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HomeImage" (
    "slot" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "alt" TEXT,

    CONSTRAINT "HomeImage_pkey" PRIMARY KEY ("slot")
);

-- CreateTable
CREATE TABLE "StoryProfile" (
    "userId" TEXT NOT NULL,
    "displayName" TEXT,
    "intro" TEXT,
    "interests" TEXT,
    "favoriteSong" TEXT,
    "favoriteArtist" TEXT,
    "favoriteMovie" TEXT,
    "favoriteFood" TEXT,
    "portraitId" TEXT,
    "detailImage1Id" TEXT,
    "detailImage2Id" TEXT,
    "publicFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoryProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Memory" (
    "id" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "occurredOn" DATE NOT NULL,
    "location" TEXT,
    "publishedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Memory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoryImage" (
    "memoryId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "alt" TEXT,

    CONSTRAINT "MemoryImage_pkey" PRIMARY KEY ("memoryId","assetId")
);

-- CreateTable
CREATE TABLE "StoryAudit" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoryAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_publicId_key" ON "MediaAsset"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_providerId_key" ON "MediaAsset"("providerId");

-- CreateIndex
CREATE INDEX "MediaAsset_uploadedById_createdAt_idx" ON "MediaAsset"("uploadedById", "createdAt");

-- CreateIndex
CREATE INDEX "HomeImage_assetId_idx" ON "HomeImage"("assetId");

-- CreateIndex
CREATE INDEX "StoryProfile_portraitId_idx" ON "StoryProfile"("portraitId");

-- CreateIndex
CREATE INDEX "StoryProfile_detailImage1Id_idx" ON "StoryProfile"("detailImage1Id");

-- CreateIndex
CREATE INDEX "StoryProfile_detailImage2Id_idx" ON "StoryProfile"("detailImage2Id");

-- CreateIndex
CREATE INDEX "Memory_archivedAt_occurredOn_id_idx" ON "Memory"("archivedAt", "occurredOn", "id");

-- CreateIndex
CREATE INDEX "Memory_public_timeline_idx" ON "Memory"("occurredOn", "id") WHERE ("publishedAt" IS NOT NULL AND "archivedAt" IS NULL);

-- CreateIndex
CREATE INDEX "MemoryImage_assetId_idx" ON "MemoryImage"("assetId");

-- CreateIndex
CREATE UNIQUE INDEX "MemoryImage_memoryId_position_key" ON "MemoryImage"("memoryId", "position");

-- CreateIndex
CREATE INDEX "StoryAudit_resource_resourceId_createdAt_idx" ON "StoryAudit"("resource", "resourceId", "createdAt");

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomeImage" ADD CONSTRAINT "HomeImage_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryProfile" ADD CONSTRAINT "StoryProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryProfile" ADD CONSTRAINT "StoryProfile_portraitId_fkey" FOREIGN KEY ("portraitId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryProfile" ADD CONSTRAINT "StoryProfile_detailImage1Id_fkey" FOREIGN KEY ("detailImage1Id") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryProfile" ADD CONSTRAINT "StoryProfile_detailImage2Id_fkey" FOREIGN KEY ("detailImage2Id") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Memory" ADD CONSTRAINT "Memory_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryImage" ADD CONSTRAINT "MemoryImage_memoryId_fkey" FOREIGN KEY ("memoryId") REFERENCES "Memory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryImage" ADD CONSTRAINT "MemoryImage_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryAudit" ADD CONSTRAINT "StoryAudit_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "HomeSettings" ADD CONSTRAINT "HomeSettings_singleton" CHECK ("id" = 1);
ALTER TABLE "StoryProfile" ALTER COLUMN "publicFields" SET NOT NULL;
ALTER TABLE "StoryProfile" ADD CONSTRAINT "StoryProfile_distinct_images" CHECK ("portraitId" <> "detailImage1Id" AND "portraitId" <> "detailImage2Id" AND "detailImage1Id" <> "detailImage2Id");
ALTER TABLE "MemoryImage" ADD CONSTRAINT "MemoryImage_position_nonnegative" CHECK ("position" >= 0);
INSERT INTO "HomeSettings" ("id", "updatedAt") VALUES (1, CURRENT_TIMESTAMP);

COMMIT;
