import { z } from "zod";
import { profileFields, storyPhoto, type ProfileCard, type ProfileField } from "./fields";

export const profilePersonalFields = ["interests", "favoriteSong", "favoriteArtist", "favoriteMovie", "favoriteFood"] as const;
export const profileTextFields = ["displayName", "intro", ...profilePersonalFields] as const;
export const profileTextLimits = {
  displayName: 60, intro: 500, interests: 300, favoriteSong: 300, favoriteArtist: 300,
  favoriteMovie: 300, favoriteFood: 300,
} as const;
export type ProfileTextField = (typeof profileTextFields)[number];
export const profileTextShape = {
  displayName: z.string().max(profileTextLimits.displayName),
  intro: z.string().max(profileTextLimits.intro),
  interests: z.string().max(profileTextLimits.interests),
  favoriteSong: z.string().max(profileTextLimits.favoriteSong),
  favoriteArtist: z.string().max(profileTextLimits.favoriteArtist),
  favoriteMovie: z.string().max(profileTextLimits.favoriteMovie),
  favoriteFood: z.string().max(profileTextLimits.favoriteFood),
};
const asset = z.uuid().nullable();
const flags = z.array(z.enum(profileFields)).max(profileFields.length);
export const profileRevisionSchema = z.strictObject({
  ...profileTextShape, version: z.number().int().nonnegative(),
  portraitId: asset, detailImage1Id: asset, detailImage2Id: asset, publicFields: flags,
});
export const profilePatchSchema = z.strictObject({
  ...profileTextShape, portraitId: asset, visibility: z.partialRecord(z.enum(profileFields), z.boolean()),
}).partial();
export type ProfileRevision = z.infer<typeof profileRevisionSchema>;
export type ProfilePatch = z.infer<typeof profilePatchSchema>;
export type ProfileAccount = Pick<ProfileCard, "slot"> & {
  fallbackName: string;
  details: Partial<Record<"fullName" | "gender" | "dateOfBirth" | "zodiac", string>>;
};
export type OwnerProfile = { account: ProfileAccount; revision: ProfileRevision };

export function profileRevision(row: ({
  [field in ProfileTextField]: string | null
} & { portraitId: string | null; detailImage1Id: string | null; detailImage2Id: string | null;
  publicFields: string[]; version: number }) | null): ProfileRevision {
  return {
    displayName: row?.displayName ?? "", intro: row?.intro ?? "",
    interests: row?.interests ?? "", favoriteSong: row?.favoriteSong ?? "",
    favoriteArtist: row?.favoriteArtist ?? "", favoriteMovie: row?.favoriteMovie ?? "",
    favoriteFood: row?.favoriteFood ?? "", version: row?.version ?? 0,
    portraitId: row?.portraitId ?? null, detailImage1Id: row?.detailImage1Id ?? null,
    detailImage2Id: row?.detailImage2Id ?? null,
    publicFields: profileFields.filter((field) => row?.publicFields.includes(field)),
  };
}

export function profileCard(account: ProfileAccount, revision: ProfileRevision, privateView = false): ProfileCard {
  const name = revision.displayName.trim() || account.fallbackName;
  const values = { ...account.details };
  const details: ProfileCard["details"] = {};
  const canSee = (field: ProfileField) => privateView || revision.publicFields.includes(field);
  for (const field of ["fullName", "gender", "dateOfBirth", "zodiac"] as const) {
    if (values[field] && canSee(field)) details[field] = values[field];
  }
  for (const field of profilePersonalFields) {
    if (revision[field].trim() && canSee(field)) details[field] = revision[field].trim();
  }
  return {
    slot: account.slot, name, intro: revision.intro.trim(), details,
    portrait: revision.portraitId ? storyPhoto(revision.portraitId, name) : null,
    photos: canSee("detailImages") ? [revision.detailImage1Id, revision.detailImage2Id].flatMap(
      (id) => id ? [storyPhoto(id, name, 1200)] : [],
    ) : [],
  };
}

export function profileChanges(base: ProfileRevision, draft: ProfileRevision): ProfilePatch {
  const changes: ProfilePatch = {};
  for (const field of profileTextFields) {
    if (base[field].trim() !== draft[field].trim()) changes[field] = draft[field].trim();
  }
  if (base.portraitId !== draft.portraitId) changes.portraitId = draft.portraitId;
  for (const field of profileFields) {
    const enabled = draft.publicFields.includes(field);
    if (base.publicFields.includes(field) !== enabled) (changes.visibility ??= {})[field] = enabled;
  }
  return changes;
}
