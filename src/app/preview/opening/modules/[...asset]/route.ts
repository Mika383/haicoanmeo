import { openingAsset } from "../assets";

export async function GET(_request: Request, { params }: { params:Promise<{asset:string[]}> }) {
  if (process.env.NODE_ENV !== "development") return new Response(null, {status:404});
  return openingAsset((await params).asset.join("/"));
}

