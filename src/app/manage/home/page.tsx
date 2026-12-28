import { ChevronDown } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { StoryEditor } from "@/components/story/editor";
import {
  StoryManageSection,
  StoryManageShell,
} from "@/components/story/manage-shell";
import { StoryPhotoPicker } from "@/components/story/photo-editor";
import type { PhotoPreparation } from "@/components/story/photo-preparation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireOwner } from "@/lib/auth/server";
import { saveHome } from "@/lib/story/actions";
import { readHomeSettings } from "@/lib/story/data";
import {
  homeCopySlots,
  homeImageSlots,
  type HomeImageSlot,
} from "@/lib/story/fields";

const brandSlots: HomeImageSlot[] = [
  "logoIcon",
  "logoWordmark",
  "logoFull",
  "motif",
];
const photoPreparation = {
  cover: { aspectRatio: 1.04, arch: true },
  polaroid1: { aspectRatio: 1.12 },
  polaroid2: { aspectRatio: 1.12 },
  polaroid3: { aspectRatio: 1.12 },
  ending: { aspectRatio: 16 / 9, responsive: true },
  logoIcon: "original",
  logoWordmark: "original",
  logoFull: "original",
  motif: "original",
} satisfies Record<HomeImageSlot, PhotoPreparation>;
const photoGroups = [
  {
    title: "sharedPhotos",
    slots: homeImageSlots.filter((slot) => !brandSlots.includes(slot)),
  },
  { title: "brandPhotos", slots: brandSlots },
] as const;

export default async function HomeEditorPage() {
  await requireOwner();
  const [t, home] = await Promise.all([
    getTranslations("story"),
    readHomeSettings(),
  ]);
  return (
    <StoryManageShell section="home" title={t("home")}>
      <StoryEditor action={saveHome} revision={home.version}>
        <StoryManageSection title={t("counterSettings")}>
          <div className="grid max-w-sm gap-2">
            <Label htmlFor="story-start">{t("relationshipDate")}</Label>
            <Input
              id="story-start"
              type="date"
              name="start"
              min="0100-01-01"
              defaultValue={home.start}
              className="h-11"
            />
          </div>
          <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="counterPublic"
              defaultChecked={home.counterPublic}
              className="size-4 shrink-0 accent-primary"
            />
            {t("showCounter")}
          </label>
        </StoryManageSection>
        <details className="group rounded-2xl border bg-card text-card-foreground">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-6 [&::-webkit-details-marker]:hidden">
            {t("sharedCopy")}
            <ChevronDown
              className="size-5 text-muted-foreground group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="grid gap-4 border-t p-4 sm:grid-cols-2 sm:p-6">
            {homeCopySlots.map((slot) => (
              <div className="grid gap-2" key={slot}>
                <Label htmlFor={`story-${slot}`}>{t(slot)}</Label>
                <Input
                  id={`story-${slot}`}
                  name={`copy-${slot}`}
                  placeholder={t(slot)}
                  defaultValue={home.copy[slot] ?? ""}
                  maxLength={500}
                  className="h-11"
                />
              </div>
            ))}
          </div>
        </details>
        {photoGroups.map(({ title, slots }) => (
          <StoryManageSection
            key={title}
            title={t(title)}
            description={t(
              title === "brandPhotos" ? "uploadBrandFormat" : "uploadFormat",
            )}
          >
            <div className="grid gap-4 min-[620px]:grid-cols-2 xl:grid-cols-3">
              {slots.map((slot) => (
                <StoryPhotoPicker
                  key={slot}
                  initial={home.photos[slot]}
                  title={t(slot === "ending" ? "endingPhoto" : slot)}
                  name={`asset-${slot}`}
                  altName={`alt-${slot}`}
                  preparation={photoPreparation[slot]}
                />
              ))}
            </div>
          </StoryManageSection>
        ))}
      </StoryEditor>
    </StoryManageShell>
  );
}
