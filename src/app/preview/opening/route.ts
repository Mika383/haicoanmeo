import { previewDocument } from "./document";

export function GET(request: Request) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status:404 });
  const url = new URL(request.url);
  return new Response(previewDocument(url), {
    headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-store" },
  });
}

