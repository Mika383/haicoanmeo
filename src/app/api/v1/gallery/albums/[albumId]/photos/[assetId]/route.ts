import { z } from "zod";
import { canManageGallery, visibleAlbum } from "@/lib/gallery/data";
import { getPrisma } from "@/lib/prisma";
import { deliverStoryPhoto, photoResponse } from "@/lib/story/cloudinary";

const photoParams = z.object({ albumId: z.uuid(), assetId: z.uuid() });

export async function GET(
  request: Request,
  { params }: { params: Promise<{ albumId: string; assetId: string }> },
) {
  const result = photoParams.safeParse(await params);
  if (!result.success) return photoResponse(404);
  const admin = await canManageGallery();
  const photo = await getPrisma().galleryPhoto.findFirst({
    where: {
      ...result.data,
      album: visibleAlbum(admin),
      asset: { readyAt: { not: null } },
    },
    select: { asset: { select: { publicId: true } } },
  });
  return photo
    ? deliverStoryPhoto(photo.asset.publicId, request.url)
    : photoResponse(404);
}
