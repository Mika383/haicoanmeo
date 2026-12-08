import "server-only";

import { v2 as cloudinary } from "cloudinary";

const widths = new Set([320, 480, 800, 1200, 1600]);
const noStore = { "Cache-Control": "private, no-store" };

export function photoResponse(status: number) {
  return new Response(null, { status, headers: noStore });
}

export function storyCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret)
    throw new Error("Cloudinary is not configured");
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  return { cloudinary, cloudName, apiKey, apiSecret };
}

export async function deliverStoryPhoto(publicId: string, requestUrl: string) {
  const requestedWidth = Number(new URL(requestUrl).searchParams.get("w"));
  const width = widths.has(requestedWidth) ? requestedWidth : 800;
  try {
    const { cloudinary } = storyCloudinary();
    const url = cloudinary.url(publicId, {
      type: "authenticated",
      resource_type: "image",
      sign_url: true,
      secure: true,
      transformation: [
        { width, crop: "limit", quality: "auto:good", fetch_format: "webp" },
      ],
    });
    const upstream = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    if (!upstream.ok || !upstream.body) return photoResponse(502);
    const mime = upstream.headers.get("content-type");
    if (!mime?.startsWith("image/") || mime.startsWith("image/svg")) {
      await upstream.body.cancel();
      return photoResponse(502);
    }
    return new Response(upstream.body, {
      headers: {
        ...noStore,
        "Content-Type": mime,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return photoResponse(503);
  }
}
