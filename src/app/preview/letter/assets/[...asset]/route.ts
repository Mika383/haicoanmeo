export async function GET(_request: Request, { params }: { params: Promise<{ asset: string[] }> }) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const { previewAsset } = await import("@/components/story/letter-scene/preview-assets");
  const asset = await previewAsset((await params).asset.join("/"));
  if (!asset) return new Response(null, { status: 404 });
  return new Response(asset.content, {
    headers: {
      "Content-Type": asset.type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
