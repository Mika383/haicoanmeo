export async function GET(_request: Request, { params }: { params: Promise<{ asset: string[] }> }) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const { clockPreviewAsset } = await import("@/components/story/clock-scene/preview-assets");
  const asset = await clockPreviewAsset((await params).asset.join("/"));
  if (!asset) return new Response(null, { status: 404 });
  return new Response(asset.content, {
    headers: {
      "Content-Type": asset.type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
