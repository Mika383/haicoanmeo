"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { requireOwner } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";
import type { StoryFormState } from "@/lib/story/actions";
import { imageInput, jsonInput, version } from "@/lib/story/form-values";

const albumInput = z.object({
  id: z.uuid(),
  version,
  title: z.string().trim().min(1).max(150),
  visibility: z.enum(["private", "public"]),
  images: z.array(imageInput),
});

export async function saveAlbum(
  _previous: StoryFormState,
  form: FormData,
): Promise<StoryFormState> {
  const { user } = await requireOwner();
  const result = albumInput.safeParse({
    ...Object.fromEntries(form),
    images: jsonInput(form, "images"),
  });
  if (!result.success) {
    return {
      status: "invalid",
      field: String(result.error.issues[0]?.path[0] ?? ""),
    };
  }

  const { id, version: revision, title, visibility, images } = result.data;
  const assetIds = images.map((image) => image.assetId);
  if (new Set(assetIds).size !== assetIds.length) {
    return { status: "invalid", field: "images" };
  }

  try {
    const saved = await getPrisma().$transaction(async (tx) => {
      const current = await tx.galleryAlbum.findUnique({
        where: { id },
        select: { publishedAt: true, version: true },
      });
      if ((current?.version ?? 0) !== revision)
        return { status: "stale" } as const;

      if (assetIds.length) {
        const allowed = await tx.mediaAsset.count({
          where: {
            id: { in: assetIds },
            readyAt: { not: null },
            OR: [
              { uploadedById: user.id },
              { galleryPhotos: { some: { albumId: id } } },
            ],
          },
        });
        if (allowed !== assetIds.length)
          return { status: "invalid", field: "images" } as const;
      }

      const publishedAt =
        visibility === "public" ? (current?.publishedAt ?? new Date()) : null;
      if (current) {
        const updated = await tx.galleryAlbum.updateMany({
          where: { id, version: revision },
          data: { title, publishedAt, version: { increment: 1 } },
        });
        if (!updated.count) return { status: "stale" } as const;
        await tx.galleryPhoto.deleteMany({ where: { albumId: id } });
      } else {
        await tx.galleryAlbum.create({
          data: { id, title, publishedAt, createdById: user.id, version: 1 },
        });
      }

      if (images.length) {
        await tx.galleryPhoto.createMany({
          data: images.map(({ assetId, alt }, position) => ({
            albumId: id,
            assetId,
            alt: alt || null,
            position,
          })),
        });
      }
      let action = current ? "UPDATED" : "CREATED";
      if (publishedAt && !current?.publishedAt) action = "PUBLISHED";
      if (!publishedAt && current?.publishedAt) action = "UNPUBLISHED";
      await tx.storyAudit.create({
        data: { actorId: user.id, action, resource: "ALBUM", resourceId: id },
      });
      return { status: "saved" } as const;
    });
    if (saved.status !== "saved") return saved;
    revalidatePath("/gallery");
    revalidatePath(`/gallery/${id}`);
    revalidatePath("/manage/gallery");
    revalidatePath(`/manage/gallery/${id}`);
    return { status: "saved", version: revision + 1, href: "/manage/gallery" };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2034"].includes(error.code)
    ) {
      return { status: "stale" };
    }
    console.error(
      JSON.stringify({
        level: "error",
        source: "gallery",
        operation: "save-album",
      }),
    );
    return { status: "failed" };
  }
}
