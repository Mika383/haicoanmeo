import { clockDocument } from "@/components/story/clock-scene/document";

export function GET() {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  return new Response(clockDocument(), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
