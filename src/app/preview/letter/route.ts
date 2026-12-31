import { letterDocument } from "@/components/story/letter-scene/markup";

export function GET() {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  return new Response(letterDocument(), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
