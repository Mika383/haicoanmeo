BEGIN;

CREATE TABLE "GalleryAlbum" (
    "id" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GalleryAlbum_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GalleryAlbum_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "GalleryPhoto" (
    "albumId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "alt" TEXT,

    CONSTRAINT "GalleryPhoto_pkey" PRIMARY KEY ("albumId", "assetId"),
    CONSTRAINT "GalleryPhoto_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "GalleryAlbum"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GalleryPhoto_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "GalleryAlbum_createdAt_id_idx" ON "GalleryAlbum"("createdAt", "id");
CREATE UNIQUE INDEX "GalleryPhoto_albumId_position_key" ON "GalleryPhoto"("albumId", "position");
CREATE INDEX "GalleryPhoto_assetId_idx" ON "GalleryPhoto"("assetId");

COMMIT;
