import { randomUUID } from "node:crypto";
import { ArrowLeft } from "lucide-react";
import Link from "@/components/route-link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { StoryEditor } from "@/components/story/editor";
import {
  StoryManageSection,
  StoryManageShell,
} from "@/components/story/manage-shell";
import { PhotoCollectionEditor } from "@/components/story/photo-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireOwner } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";
import { localCalendarDate } from "@/lib/profile/fields";
import { archiveMemory, saveMemory } from "@/lib/story/actions";
import { memoryPhotoPreparation } from "@/components/story/home-photo-preparation";
import { storyPhoto } from "@/lib/story/data";
import { asCalendarDate } from "@/lib/story/fields";

export default async function MemoryEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireOwner();
  const { id } = await params;
  if (id !== "new" && !z.uuid().safeParse(id).success) notFound();
  const [t, memory] = await Promise.all([
    getTranslations("story"),
    id === "new"
      ? null
      : getPrisma().memory.findFirst({
          where: { id, archivedAt: null },
          include: { images: { orderBy: { position: "asc" } } },
        }),
  ]);
  if (id !== "new" && !memory) notFound();
  return (
    <StoryManageShell
      section="memories"
      title={t(memory ? "editMemory" : "newMemory")}
      actions={
        <Button asChild variant="outline" className="h-11 px-4">
          <Link href="/manage/memories">
            <ArrowLeft aria-hidden="true" />
            {t("backToMemories")}
          </Link>
        </Button>
      }
    >
      <StoryEditor action={saveMemory} revision={memory?.version ?? 0}>
        <input type="hidden" name="id" value={memory?.id ?? randomUUID()} />
        <StoryManageSection title={t("memoryDetails")}>
          <div className="grid gap-2">
            <Label htmlFor="memory-title">{t("title")}</Label>
            <Input
              id="memory-title"
              name="title"
              required
              maxLength={150}
              defaultValue={memory?.title}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="memory-date">{t("date")}</Label>
              <Input
                id="memory-date"
                name="date"
                type="date"
                min="0100-01-01"
                required
                defaultValue={
                  memory
                    ? asCalendarDate(memory.occurredOn)
                    : localCalendarDate()
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="memory-location">{t("location")}</Label>
              <Input
                id="memory-location"
                name="location"
                maxLength={160}
                defaultValue={memory?.location ?? ""}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="memory-summary">{t("summary")}</Label>
            <Input
              id="memory-summary"
              name="summary"
              maxLength={350}
              defaultValue={memory?.summary}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="memory-body">{t("body")}</Label>
            <textarea
              id="memory-body"
              name="body"
              rows={7}
              maxLength={25_000}
              className="w-full rounded-lg border border-input bg-background p-3 text-base focus-visible:outline-2 focus-visible:outline-ring sm:text-sm"
              defaultValue={memory?.body}
            />
          </div>
        </StoryManageSection>
        <StoryManageSection title={t("photos")} description={t("photosOrder")}>
          <PhotoCollectionEditor
            review={{
              title: t("photos"),
              preparation: memoryPhotoPreparation,
            }}
            initial={
              memory?.images.map((image) =>
                storyPhoto(image.assetId, image.alt ?? "", 320),
              ) ?? []
            }
          />
        </StoryManageSection>
        <StoryManageSection
          title={t("visibility")}
          description={t("memoryVisibilityDescription")}
        >
          <div className="grid max-w-sm gap-2">
            <Label htmlFor="memory-visibility">{t("visibility")}</Label>
            <select
              name="visibility"
              id="memory-visibility"
              className="h-11 rounded-lg border border-input bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-ring sm:text-sm"
              defaultValue={memory?.publishedAt ? "public" : "draft"}
            >
              <option value="draft">{t("draft")}</option>
              <option value="public">{t("public")}</option>
            </select>
          </div>
        </StoryManageSection>
      </StoryEditor>
      {memory && (
        <StoryManageSection title={t("archive")} description={t("archiveNote")}>
          <StoryEditor action={archiveMemory} revision={memory.version} archive>
            <input type="hidden" name="id" value={memory.id} />
          </StoryEditor>
        </StoryManageSection>
      )}
    </StoryManageShell>
  );
}
