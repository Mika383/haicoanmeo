import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getOwnerSession } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";
import { storyAnswer, storyError } from "@/lib/story/api";
import { storyCloudinary } from "@/lib/story/cloudinary";
import { storyPhoto } from "@/lib/story/data";
import { maxStoryImageBytes, storyUploadFormats } from "@/lib/story/fields";

const uploadSchema = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("reserve"),
    bytes: z.number().int().min(1).max(maxStoryImageBytes),
    mime: z.enum(["image/jpeg", "image/png", "image/webp", "image/avif"]),
  }),
  z.object({ operation: z.literal("finalize"), id: z.uuid() }),
]);
const receiptSchema = z.object({
  asset_id: z.string().min(1),
  public_id: z.string(),
  type: z.literal("authenticated"),
  etag: z.string().min(1),
  resource_type: z.literal("image"),
  format: z.enum(storyUploadFormats),
  bytes: z.number().int().min(1).max(maxStoryImageBytes),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
});
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return storyError("PERMISSION_DENIED");
  }
  const session = await getOwnerSession();
  if (!session || session.user.mustChangePassword) {
    return storyError("PERMISSION_DENIED");
  }
  const parsed = uploadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return storyError("VALIDATION_ERROR");
  const userId = session.user.id;
  const db = getPrisma();

  try {
    const { cloudinary, cloudName, apiKey, apiSecret } = storyCloudinary();
    if (parsed.data.operation === "reserve") {
      const recent = await db.mediaAsset.count({
        where: {
          uploadedById: userId,
          createdAt: { gte: new Date(Date.now() - 60_000) },
        },
      });
      if (recent >= 30) return storyError("RATE_LIMITED");
      const id = randomUUID();
      const publicId = `haicoanmeo/story/${id}`;
      const parameters = {
        public_id: publicId,
        type: "authenticated",
        overwrite: "false",
        allowed_formats: storyUploadFormats.join(","),
        timestamp: String(Math.floor(Date.now() / 1000)),
      };
      const signature = cloudinary.utils.api_sign_request(
        parameters,
        apiSecret,
      );
      await db.mediaAsset.create({
        data: { id, publicId, uploadedById: userId },
      });
      return storyAnswer(
        {
          id,
          endpoint: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
          fields: { ...parameters, api_key: apiKey, signature },
        },
        201,
      );
    }

    const asset = await db.mediaAsset.findFirst({
      where: { id: parsed.data.id, uploadedById: userId },
    });
    if (!asset) return storyError("RESOURCE_NOT_FOUND");
    if (!asset.readyAt) {
      const response: unknown = await cloudinary.api.resource(asset.publicId, {
        type: "authenticated",
        resource_type: "image",
        image_metadata: true,
      });
      const receipt = receiptSchema.safeParse(response);
      if (!receipt.success || receipt.data.public_id !== asset.publicId) {
        return storyError("VALIDATION_ERROR", 422);
      }
      const { asset_id, etag, format, bytes, width, height } = receipt.data;
      await db.mediaAsset.updateMany({
        where: { id: asset.id, readyAt: null },
        data: {
          providerId: asset_id,
          etag,
          format,
          bytes,
          width,
          height,
          readyAt: new Date(),
        },
      });
    }
    return storyAnswer(storyPhoto(asset.id));
  } catch {
    console.error(
      JSON.stringify({
        level: "error",
        source: "story.upload",
        operation: parsed.data.operation,
      }),
    );
    return storyError("UPLOAD_UNAVAILABLE");
  }
}
