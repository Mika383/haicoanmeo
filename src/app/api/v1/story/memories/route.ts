import { publicTimeline } from "@/lib/story/data";
import { storyAnswer, storyError } from "@/lib/story/api";

export async function GET(request: Request) {
  const cursor = new URL(request.url).searchParams.get("cursor") ?? undefined;
  try {
    return storyAnswer(await publicTimeline(cursor));
  } catch {
    return storyError("INTERNAL_ERROR");
  }
}
