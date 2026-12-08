import { publicMemory } from "@/lib/story/data";
import { storyAnswer, storyError } from "@/lib/story/api";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const memory = await publicMemory(id);
    return memory ? storyAnswer(memory) : storyError("RESOURCE_NOT_FOUND");
  } catch {
    return storyError("INTERNAL_ERROR");
  }
}
