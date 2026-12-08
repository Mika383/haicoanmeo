import { randomUUID } from "node:crypto";
import { ArrowUpRight } from "lucide-react";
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
import { saveAlbum } from "@/lib/gallery/actions";
import { readAlbumForEdit } from "@/lib/gallery/data";

export default async function AlbumEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireOwner();
  const { id } = await params;
  const creating = id === "new";
  if (!creating && !z.uuid().safeParse(id).success) notFound();
  const [t, album] = await Promise.all([
    getTranslations("story"),
    creating ? null : readAlbumForEdit(id),
  ]);
  if (!creating && !album) notFound();
  const visibility = album?.isPublic ? "public" : "private";

  return (
    <StoryManageShell
      section="gallery"
      title={t(creating ? "newAlbum" : "editAlbum")}
      actions={
        album && (
          <Button asChild variant="outline" className="h-11 px-4">
            <Link href={`/gallery/${id}`}>
              {t("viewAlbum")}
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </Button>
        )
      }
    >
      <StoryEditor action={saveAlbum} revision={album?.version ?? 0}>
        <input type="hidden" name="id" value={creating ? randomUUID() : id} />
        <StoryManageSection title={t("albumDetails")}>
          <div className="grid max-w-md gap-2">
            <Label htmlFor="album-title">{t("albumName")}</Label>
            <Input
              id="album-title"
              name="title"
              defaultValue={album?.title}
              required
              maxLength={150}
              className="h-11"
            />
          </div>
          <fieldset className="grid gap-3">
            <legend className="mb-2 text-sm font-medium">
              {t("visibility")}
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 has-[:checked]:border-primary has-[:checked]:bg-secondary/60">
                <input
                  type="radio"
                  name="visibility"
                  value="private"
                  defaultChecked={visibility === "private"}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span className="grid gap-1">
                  <span className="text-sm font-medium">
                    {t("privateAlbum")}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t("albumPrivateHint")}
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 has-[:checked]:border-primary has-[:checked]:bg-secondary/60">
                <input
                  type="radio"
                  name="visibility"
                  value="public"
                  defaultChecked={visibility === "public"}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span className="grid gap-1">
                  <span className="text-sm font-medium">{t("public")}</span>
                  <span className="text-sm text-muted-foreground">
                    {t("albumPublicHint")}
                  </span>
                </span>
              </label>
            </div>
          </fieldset>
        </StoryManageSection>
        <StoryManageSection title={t("photos")} description={t("photosOrder")}>
          <PhotoCollectionEditor initial={album?.photos ?? []} multiple />
        </StoryManageSection>
      </StoryEditor>
    </StoryManageShell>
  );
}
