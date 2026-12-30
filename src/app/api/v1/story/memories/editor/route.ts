import { z } from "zod";
import { getOwnerSession } from "@/lib/auth/server";
import { storyAnswer, storyError } from "@/lib/story/api";
import { editMemoryIndex, editMemoryPage } from "@/lib/story/data";

export async function GET(request: Request) {
  try {
    const session = await getOwnerSession();
    if (session?.user.mustChangePassword !== false) return storyError("PERMISSION_DENIED");
    const ids = new URL(request.url).searchParams.get("ids");
    if (ids === null) return storyAnswer(await editMemoryIndex());
    const parsed = z.array(z.uuid()).min(1).max(12).safeParse(ids.split(","));
    if (!parsed.success) return storyError("VALIDATION_ERROR");
    return storyAnswer(await editMemoryPage(parsed.data));
  } catch {
    return storyError("INTERNAL_ERROR");
  }
}
