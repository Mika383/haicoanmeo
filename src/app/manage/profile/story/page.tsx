import Link from "@/components/route-link";
import { getTranslations } from "next-intl/server";
import { StoryEditor } from "@/components/story/editor";
import {
  StoryManageSection,
  StoryManageShell,
} from "@/components/story/manage-shell";
import { StoryPhotoPicker } from "@/components/story/photo-editor";
import { portraitPreparation } from "@/components/story/home-photo-preparation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireOwner } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";
import { saveStoryProfile } from "@/lib/story/actions";
import { storyPhoto } from "@/lib/story/data";
import { profileFields } from "@/lib/story/fields";

const personalText = [
  "interests",
  "favoriteSong",
  "favoriteArtist",
  "favoriteMovie",
  "favoriteFood",
] as const;

export default async function StoryProfileEditorPage() {
  const { user } = await requireOwner();
  const [t, profile] = await Promise.all([
    getTranslations("story"),
    getPrisma().storyProfile.findUnique({ where: { userId: user.id } }),
  ]);
  const photos = [
    { field: "portraitId", label: "portrait", id: profile?.portraitId },
    {
      field: "detailImage1Id",
      label: "detailImage1",
      id: profile?.detailImage1Id,
    },
    {
      field: "detailImage2Id",
      label: "detailImage2",
      id: profile?.detailImage2Id,
    },
  ] as const;
  return (
    <StoryManageShell section="profile" title={t("profile")}>
      <StoryEditor action={saveStoryProfile} revision={profile?.version ?? 0}>
        <StoryManageSection title={t("introSettings")}>
          <div className="grid gap-2">
            <Label htmlFor="story-name">{t("displayName")}</Label>
            <Input
              id="story-name"
              name="displayName"
              maxLength={60}
              defaultValue={profile?.displayName ?? ""}
              className="h-11"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="story-intro">{t("intro")}</Label>
            <textarea
              id="story-intro"
              name="intro"
              rows={3}
              maxLength={500}
              className="rounded-lg border border-input bg-background p-3 text-base focus-visible:outline-2 focus-visible:outline-ring sm:text-sm"
              defaultValue={profile?.intro ?? ""}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            <Link
              href="/manage/profile"
              className="underline underline-offset-4"
            >
              {t("profileAccountNote")}
            </Link>
          </p>
        </StoryManageSection>
        <StoryManageSection title={t("favoriteThings")}>
          <div className="grid gap-3 sm:grid-cols-2">
            {personalText.map((key) => (
              <div className="grid gap-2" key={key}>
                <Label htmlFor={`story-${key}`}>{t(key)}</Label>
                <Input
                  id={`story-${key}`}
                  name={key}
                  maxLength={300}
                  defaultValue={profile?.[key] ?? ""}
                  className="h-11"
                />
              </div>
            ))}
          </div>
        </StoryManageSection>
        <StoryManageSection
          title={t("personalPhotos")}
          description={t("personalPhotoNote")}
        >
          <p className="text-sm text-muted-foreground">{t("uploadFormat")}</p>
          <div className="grid gap-4 min-[620px]:grid-cols-2 xl:grid-cols-3">
            {photos.map(({ id, field, label }) => (
              <StoryPhotoPicker
                key={field}
                title={t(label)}
                name={field}
                initial={id ? storyPhoto(id, "", 320) : null}
                preparation={
                  field === "portraitId"
                    ? portraitPreparation
                    : "sourceRatio"
                }
              />
            ))}
          </div>
        </StoryManageSection>
        <StoryManageSection
          title={t("profileVisibility")}
          description={t("profileVisibilityDescription")}
        >
          <div className="grid gap-x-5 gap-y-1 sm:grid-cols-2">
            {profileFields.map((field) => (
              <label
                className="flex min-h-11 cursor-pointer items-center gap-3 border-b text-sm"
                key={field}
              >
                <input
                  type="checkbox"
                  name="publicFields"
                  value={field}
                  defaultChecked={
                    profile?.publicFields.includes(field) ?? false
                  }
                  className="size-4 shrink-0 accent-primary"
                />
                {t(field)}
              </label>
            ))}
          </div>
        </StoryManageSection>
      </StoryEditor>
    </StoryManageShell>
  );
}
