import "server-only";

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getOwnerSession } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";

const albumCursor = z.object({ id: z.uuid(), createdAt: z.iso.datetime() });
const photoFields = { assetId: true, position: true, alt: true } as const;
const byPosition = { position: "asc" } as const;
const albumsPerPage = 12;
const photosPerPage = 24;

export async function canManageGallery() {
  const session = await getOwnerSession();
  return session?.user.mustChangePassword === false;
}

export function visibleAlbum(admin: boolean): Prisma.GalleryAlbumWhereInput {
  return admin ? {} : { publishedAt: { not: null } };
}

function decodeCursor(cursor: string | undefined) {
  if (typeof cursor !== "string" || cursor.length > 200) return null;
  try {
    const parsed = albumCursor.safeParse(
      JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function photoUrl(albumId: string, assetId: string, width: number) {
  return `/api/v1/gallery/albums/${albumId}/photos/${assetId}?w=${width}`;
}

function galleryPhoto(
  albumId: string,
  photo: { assetId: string; alt: string | null; position: number },
) {
  return {
    id: photo.assetId,
    alt: photo.alt ?? "",
    position: photo.position,
    url: photoUrl(albumId, photo.assetId, 480),
    fullUrl: photoUrl(albumId, photo.assetId, 1600),
  };
}

export async function listAlbums(cursor: string | undefined, admin = false) {
  const after = decodeCursor(cursor);
  const createdAt = after ? new Date(after.createdAt) : undefined;
  const rows = await getPrisma().galleryAlbum.findMany({
    where: {
      ...visibleAlbum(admin),
      ...(after && createdAt
        ? {
            OR: [
              { createdAt: { lt: createdAt } },
              { createdAt, id: { lt: after.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: albumsPerPage + 1,
    select: {
      id: true,
      title: true,
      publishedAt: true,
      createdAt: true,
      _count: { select: { photos: true } },
      photos: { take: 1, orderBy: byPosition, select: photoFields },
    },
  });
  const last =
    rows.length > albumsPerPage ? rows[albumsPerPage - 1] : undefined;
  return {
    albums: rows.slice(0, albumsPerPage).map((album) => ({
      id: album.id,
      title: album.title,
      isPublic: album.publishedAt !== null,
      photoCount: album._count.photos,
      cover: album.photos[0]
        ? photoUrl(album.id, album.photos[0].assetId, 480)
        : null,
    })),
    nextCursor: last
      ? Buffer.from(
          JSON.stringify({
            id: last.id,
            createdAt: last.createdAt.toISOString(),
          }),
        ).toString("base64url")
      : null,
  };
}

export async function readAlbum(
  id: string,
  cursor: string | undefined,
  admin: boolean,
) {
  const after =
    typeof cursor === "string" &&
    /^\d{1,10}$/.test(cursor) &&
    Number(cursor) <= 2_147_483_647
      ? Number(cursor)
      : null;
  const album = await getPrisma().galleryAlbum.findFirst({
    where: { id, ...visibleAlbum(admin) },
    select: {
      title: true,
      publishedAt: true,
      _count: { select: { photos: true } },
      photos: {
        where: after === null ? undefined : { position: { gt: after } },
        take: photosPerPage + 1,
        orderBy: byPosition,
        select: photoFields,
      },
    },
  });
  if (!album) return null;
  return {
    title: album.title,
    isPublic: album.publishedAt !== null,
    photoCount: album._count.photos,
    photos: album.photos
      .slice(0, photosPerPage)
      .map((photo) => galleryPhoto(id, photo)),
    nextCursor:
      album.photos.length > photosPerPage
        ? String(album.photos[photosPerPage - 1].position)
        : null,
  };
}

export async function readAlbumForEdit(id: string) {
  const album = await getPrisma().galleryAlbum.findUnique({
    where: { id },
    select: {
      title: true,
      version: true,
      publishedAt: true,
      photos: { orderBy: byPosition, select: photoFields },
    },
  });
  if (!album) return null;
  return {
    title: album.title,
    version: album.version,
    isPublic: album.publishedAt !== null,
    photos: album.photos.map((photo) => galleryPhoto(id, photo)),
  };
}
