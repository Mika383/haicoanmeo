import { z } from "zod";
import { getOwnerSession } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";
import { deliverStoryPhoto, photoResponse } from "@/lib/story/cloudinary";
import { visibleMediaFilter } from "@/lib/story/data";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return photoResponse(404);
  const session = await getOwnerSession();
  const ownerId =
    session?.user.mustChangePassword === false ? session.user.id : undefined;
  const asset = await getPrisma().mediaAsset.findFirst({
    where: { id, ...visibleMediaFilter(ownerId) },
    select: { publicId: true },
  });
  return asset
    ? deliverStoryPhoto(asset.publicId, request.url)
    : photoResponse(404);
}
