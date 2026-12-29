import { z } from "zod";
import { homeCopyLimit, homeCopySlots, profileFields, type EditableHomeImage, type HomeImageValue, type HomeImageValues, type HomeText, type HomeTextPatch, type HomeTextRevision } from "@/lib/story/fields";
import { homeImagesInput, storyDate } from "@/lib/story/form-values";
import { profileRevisionSchema, profileTextFields } from "@/lib/story/profile-values";

const profileTextEdits = profileTextFields.map((field) => `profile_${field}` as const);
const profileVisibilityEdits = profileFields.map((field) => `public_${field}` as const);

export const editGroups = {
  welcome: { fields: ["welcome", "welcomeAccent"], selectors: ["#welcome-title"] },
  photo_cover: { fields: ["photo_cover"], selectors: [".cover-photo"] },
  about: { fields: ["about", "aboutAccent"], selectors: ["#about-us-title span", "#about-us-title em"] },
  profile: { fields: [...profileTextEdits, ...profileVisibilityEdits], selectors: ["[data-own-profile] .profile-copy h2", "[data-own-profile] .profile-copy > p:last-child"] },
  portrait: { fields: ["profile_portraitId"], selectors: ["[data-own-profile] .portrait"] },
  counter: { fields: ["counter", "counterAccent"], selectors: ["#counter-title"] },
  photo_polaroid1: { fields: ["photo_polaroid1"], selectors: [".polaroid-1"] },
  photo_polaroid2: { fields: ["photo_polaroid2"], selectors: [".polaroid-2"] },
  photo_polaroid3: { fields: ["photo_polaroid3"], selectors: [".polaroid-3"] },
  start: { fields: ["start"], selectors: [".counter-values", ".counter-inner > .date-note"] },
  timeline: { fields: ["timeline", "timelineAccent"], selectors: ["#timeline-title"] },
  ending: { fields: ["ending", "endingAccent", "endingNote"], selectors: ["#ending-title", "#ending-title + p"] },
  photo_ending: { fields: ["photo_ending"], selectors: ["#ending"] },
  thanks: { fields: ["thanks", "thanksAccent", "thanksNote"], selectors: ["#thanks-title", "#thanks-title + p"] },
} as const;

export type EditGroup = keyof typeof editGroups;
export type EditField = (typeof editGroups)[EditGroup]["fields"][number];
export type ProfileEditField = Extract<EditField, `profile_${string}` | `public_${string}`>;
type TextField = Exclude<EditField, `photo_${EditableHomeImage}` | ProfileEditField>;
export type EditValue = string | HomeImageValue | boolean | null;
export const groupNames = Object.keys(editGroups) as EditGroup[];
export const photoGroups = {
  photo_cover: "cover",
  photo_polaroid1: "polaroid1",
  photo_polaroid2: "polaroid2",
  photo_polaroid3: "polaroid3",
  photo_ending: "ending",
} as const;
const homeFields = [...homeCopySlots, "start", ...Object.keys(photoGroups) as (keyof typeof photoGroups)[]] as const;
const fields = [...homeFields, ...profileTextEdits, ...profileVisibilityEdits, "profile_portraitId"] as const;

export function isProfileField(field: EditField): field is ProfileEditField {
  return field.startsWith("profile_") || field.startsWith("public_");
}

export function isProfileGroup(group: EditGroup) {
  return group === "profile" || group === "portrait";
}

export function isPhotoField(field: EditField | EditGroup): field is keyof typeof photoGroups {
  return Object.hasOwn(photoGroups, field);
}

export function fieldValue(text: HomeText, field: TextField) {
  return field === "start" ? text.start : text.copy[field] ?? "";
}

export function editValue(text: HomeText, field: EditField): EditValue {
  if (isProfileField(field)) {
    const visibility = profileFields.find((key) => `public_${key}` === field);
    if (visibility) return text.profile?.publicFields.includes(visibility) ?? false;
    const key = profileTextFields.find((key) => `profile_${key}` === field);
    return key ? text.profile?.[key] ?? "" : text.profile?.portraitId ?? null;
  }
  return isPhotoField(field) ? text.images?.[photoGroups[field]] ?? null : fieldValue(text, field);
}

export function withField(text: HomeText, field: EditField, value: EditValue): HomeText {
  const { copy, images, profile } = text;
  if (isProfileField(field)) {
    if (!profile) return text;
    const visibility = profileFields.find((key) => `public_${key}` === field);
    if (visibility && typeof value === "boolean") {
      const publicFields = profileFields.filter((key) => key === visibility ? value : profile.publicFields.includes(key));
      return { ...text, profile: { ...profile, publicFields } };
    }
    const key = profileTextFields.find((key) => `profile_${key}` === field);
    if (key && typeof value === "string") return { ...text, profile: { ...profile, [key]: value } };
    if (field === "profile_portraitId" && (typeof value === "string" || value === null))
      return { ...text, profile: { ...profile, portraitId: value } };
    return text;
  }
  if (isPhotoField(field)) {
    return typeof value === "string" || typeof value === "boolean" ? text :
      { ...text, images: { ...images, [photoGroups[field]]: value } };
  }
  if (typeof value !== "string") return text;
  return field === "start"
    ? { ...text, start: value }
    : { ...text, copy: { ...copy, [field]: value } };
}

function sameValue(first: HomeText, second: HomeText, field: EditField, trim = true) {
  if (isProfileField(field)) {
    const a = editValue(first, field), b = editValue(second, field);
    return trim && typeof a === "string" && typeof b === "string" ? a.trim() === b.trim() : a === b;
  }
  if (isPhotoField(field)) {
    const a = first.images?.[photoGroups[field]];
    const b = second.images?.[photoGroups[field]];
    return (a?.id ?? null) === (b?.id ?? null) &&
      (trim ? a?.alt.trim() : a?.alt) === (trim ? b?.alt.trim() : b?.alt);
  }
  const a = fieldValue(first, field);
  const b = fieldValue(second, field);
  return trim ? a.trim() === b.trim() : a === b;
}

export function dirtyGroups(base: HomeText, draft: HomeText) {
  return groupNames.filter((name) =>
    editGroups[name].fields.some((field) => !sameValue(base, draft, field)),
  );
}

export function changedFields(base: HomeText, draft: HomeText): HomeTextPatch {
  const copy = Object.fromEntries(
    homeCopySlots.filter((field) => !sameValue(base, draft, field))
      .map((field) => [field, fieldValue(draft, field).trim()]),
  );
  const images: HomeImageValues = {};
  for (const field of Object.keys(photoGroups) as (keyof typeof photoGroups)[]) {
    if (!sameValue(base, draft, field)) images[photoGroups[field]] = draft.images?.[photoGroups[field]] ?? null;
  }
  return {
    ...(Object.keys(copy).length > 0 && { copy }),
    ...(base.start !== draft.start && { start: draft.start }),
    ...(Object.keys(images).length > 0 && { images }),
  };
}

export function mergeText(base: HomeText, draft: HomeText, latest: HomeText, scope: "all" | "home" | "profile" = "all") {
  const conflicts: EditField[] = [];
  let merged: HomeText = latest;
  for (const field of fields) {
    if (scope !== "all" && (scope === "profile") !== isProfileField(field)) continue;
    if (sameValue(base, draft, field)) continue;
    if (!sameValue(base, latest, field) && !sameValue(draft, latest, field)) {
      conflicts.push(field);
    }
    merged = withField(merged, field, editValue(draft, field));
  }
  return { merged, conflicts };
}

export function carryTyping(sent: HomeText, draft: HomeText, latest: HomeText, scope: "home" | "profile" = "home") {
  let result = latest;
  for (const field of fields) {
    if ((scope === "profile") !== isProfileField(field)) continue;
    if (!sameValue(sent, draft, field, false)) {
      result = withField(result, field, editValue(draft, field));
    }
  }
  return result;
}

type UndoStep = { field: EditField; value: EditValue; at: number; serial: number; grouped: boolean };

export function addUndoStep(
  steps: UndoStep[], draft: HomeText, field: EditField, at: number, serial: number, group: boolean,
  typing = !isPhotoField(field),
) {
  const last = steps.at(-1);
  if (group && last?.grouped && last.field === field && at - last.at <= 700)
    return [...steps.slice(0, -1), { ...last, at, serial }];
  return [...steps.slice(-99), { field, value: editValue(draft, field), at, serial, grouped: typing }];
}

export function undoEdit(steps: UndoStep[], draft: HomeText) {
  const last = steps.at(-1);
  return last && {
    steps: steps.slice(0, -1),
    field: last.field,
    draft: withField(draft, last.field, last.value),
  };
}

export function baselineUndo(base: HomeText, draft: HomeText): UndoStep[] {
  return fields.filter((field) => !sameValue(base, draft, field))
    .map((field) => ({ field, value: editValue(base, field), at: 0, serial: 0, grouped: false }));
}

const textShape = {
  copy: z.partialRecord(z.enum(homeCopySlots), z.string().max(homeCopyLimit)),
  start: z.union([storyDate, z.literal("")]),
  images: homeImagesInput.optional(),
  profile: profileRevisionSchema.optional(),
};
const storedDraft = z.strictObject({
  ownerId: z.string(),
  base: z.strictObject({ ...textShape, version: z.number().int().nonnegative(), counterPublic: z.boolean() }),
  draft: z.strictObject(textShape),
});

export function decodeDraft(raw: string, ownerId: string, today: string, images?: HomeImageValues) {
  try {
    const parsed = storedDraft.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.ownerId !== ownerId) return null;
    const { base, draft } = parsed.data;
    // Step 1 drafts never touched photos, so both sides inherit the current images.
    if (images && !base.images && !draft.images) {
      base.images = images;
      draft.images = images;
    }
    if (draft.start !== base.start && (!draft.start || draft.start > today)) return null;
    return dirtyGroups(base, draft).length ? { base, draft } : null;
  } catch {
    return null;
  }
}

export function readDraft(ownerId: string, today: string, images?: HomeImageValues, profile?: HomeText["profile"]) {
  try {
    const raw = sessionStorage.getItem(draftKey(ownerId));
    const stored = raw ? decodeDraft(raw, ownerId, today, images) : null;
    if (stored && profile && (!stored.base.profile || !stored.draft.profile)) {
      stored.base.profile = profile;
      stored.draft.profile = profile;
    }
    return stored;
  } catch {
    return null;
  }
}

function draftKey(ownerId: string) {
  return `home-text-draft:${ownerId}`;
}

export function storeDraft(ownerId: string, base: HomeTextRevision, draft: HomeText) {
  try {
    const { copy, start, images, profile } = draft;
    if (dirtyGroups(base, draft).length)
      sessionStorage.setItem(draftKey(ownerId), JSON.stringify({ ownerId, base, draft: { copy, start, images, profile } }));
    else sessionStorage.removeItem(draftKey(ownerId));
  } catch {
    // Editing and saving can continue when tab storage is unavailable.
  }
}
