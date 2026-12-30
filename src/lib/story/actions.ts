"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getOwnerSession, requireOwner } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";
import { localCalendarDate } from "@/lib/profile/fields";
import { editableMemory, editableMemorySelect, homePhotos, homeTextRevision, readHomeEditRevision, sharedMediaFilter } from "./data";
import { profilePatchSchema, profileRevision, profileTextFields, profileTextShape, type ProfilePatch, type ProfileRevision } from "./profile-values";
import { sameMemory, type EditableMemory, type MemoryValues } from "./memory-values";
import {
  calendarDate,
  editableHomeImages,
  homeCopySlots,
  homeImageValues,
  homeImageSlots,
  profileFields,
  type HomeTextRevision,
  type EditableHomeImage,
} from "./fields";
import { homeCopyInput, homeCopyValue, homeImagesInput, imageInput, jsonInput, memoryValues, storyDate as date, version } from "./form-values";

export type StoryFormState = {
  status: "idle" | "saved" | "invalid" | "stale" | "failed";
  version?: number;
  href?: string;
  field?: string;
};
type SavedStatus = "saved" | "invalid" | "stale";

const nullableAsset = z
  .union([z.uuid(), z.literal("")])
  .transform((value) => value || null);

async function usableAssets(
  transaction: Prisma.TransactionClient,
  assets: string[],
  ownerId: string,
  shared: boolean,
) {
  const ids = [...new Set(assets)];
  if (ids.length === 0) return true;
  const count = await transaction.mediaAsset.count({
    where: {
      id: { in: ids },
      readyAt: { not: null },
      OR: [{ uploadedById: ownerId }, ...(shared ? [sharedMediaFilter()] : [])],
    },
  });
  return count === ids.length;
}

function failed(error: unknown, operation: string): StoryFormState {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2002" || error.code === "P2034")
  ) {
    return { status: "stale" };
  }
  console.error(
    JSON.stringify({ level: "error", source: "story.actions", operation }),
  );
  return { status: "failed" };
}

export async function saveHome(
  _state: StoryFormState,
  form: FormData,
): Promise<StoryFormState> {
  const { user } = await requireOwner();
  const result = z
    .object({
      version,
      start: z.union([date, z.literal("")]),
      counterPublic: z.boolean(),
      copy: z.array(
        z.object({
          key: z.enum(homeCopySlots),
          value: homeCopyValue,
        }),
      ),
      images: z.array(
        z.object({
          slot: z.enum(homeImageSlots),
          assetId: nullableAsset,
          alt: z.string().trim().max(220),
        }),
      ),
    })
    .safeParse({
      version: form.get("version"),
      start: form.get("start"),
      counterPublic: form.has("counterPublic"),
      copy: homeCopySlots.map((key) => ({
        key,
        value: form.get(`copy-${key}`),
      })),
      images: homeImageSlots.map((slot) => ({
        slot,
        assetId: form.get(`asset-${slot}`),
        alt: form.get(`alt-${slot}`),
      })),
    });
  if (!result.success)
    return {
      status: "invalid",
      field: String(result.error.issues[0]?.path[0] ?? ""),
    };
  const settings = result.data;
  try {
    const status = await getPrisma().$transaction(
      async (tx): Promise<SavedStatus> => {
        if (
          !(await usableAssets(
            tx,
            settings.images.flatMap(({ assetId }) =>
              assetId ? [assetId] : [],
            ),
            user.id,
            true,
          ))
        )
          return "invalid";
        const updated = await tx.homeSettings.updateMany({
          where: { id: 1, version: settings.version },
          data: {
            version: { increment: 1 },
            relationshipStart: settings.start
              ? calendarDate(settings.start)
              : null,
            counterPublic: settings.counterPublic,
            copy: Object.fromEntries(
              settings.copy
                .filter(({ value }) => value)
                .map(({ key, value }) => [key, value]),
            ),
          },
        });
        if (!updated.count) return "stale";
        for (const { slot, assetId, alt } of settings.images) {
          if (assetId)
            await tx.homeImage.upsert({
              where: { slot },
              create: { slot, assetId, alt },
              update: { assetId, alt },
            });
          else await tx.homeImage.deleteMany({ where: { slot } });
        }
        await tx.storyAudit.create({
          data: {
            actorId: user.id,
            action: "UPDATED",
            resource: "HOME",
            resourceId: "1",
          },
        });
        return "saved";
      },
    );
    if (status !== "saved") return { status };
    revalidatePath("/", "layout");
    return { status, version: settings.version + 1, href: "/" };
  } catch (error) {
    return failed(error, "save-home");
  }
}

export type HomeTextSave =
  | { status: "saved" | "stale"; latest: HomeTextRevision }
  | { status: "unusable"; slot: EditableHomeImage }
  | { status: "expired" | "invalid" | "failed" };

const homeTextPatch = z.strictObject({
  ownerId: z.string(),
  version: z.number().int().nonnegative(),
  copy: homeCopyInput.optional(),
  images: homeImagesInput.optional(),
  start: date.refine((value) => value <= localCalendarDate()).optional(),
}).refine(({ copy, start, images }) =>
  start !== undefined || Boolean(Object.keys(copy ?? {}).length || Object.keys(images ?? {}).length),
);

export async function saveHomeText(input: unknown): Promise<HomeTextSave> {
  try {
    const session = await getOwnerSession();
    if (session?.user.mustChangePassword !== false) return { status: "expired" };
    const parsed = homeTextPatch.safeParse(input);
    if (!parsed.success) return { status: "invalid" };
    const patch = parsed.data;
    if (patch.ownerId !== session.user.id) return { status: "expired" };

    const db = getPrisma();
    const saved = await db.$transaction(async (tx): Promise<HomeTextSave | null> => {
      const current = await tx.homeSettings.findUniqueOrThrow({ where: { id: 1 } });
      if (current.version !== patch.version) return null;

      for (const slot of editableHomeImages) {
        const image = patch.images?.[slot];
        if (image && !(await usableAssets(tx, [image.id], session.user.id, true))) {
          return { status: "unusable", slot };
        }
      }

      const copy = current.copy && typeof current.copy === "object" && !Array.isArray(current.copy)
        ? { ...current.copy }
        : {};
      for (const key of homeCopySlots) {
        const value = patch.copy?.[key];
        if (value === undefined) continue;
        if (value) copy[key] = value;
        else delete copy[key];
      }
      const updated = await tx.homeSettings.updateMany({
        where: { id: 1, version: patch.version },
        data: {
          version: { increment: 1 },
          ...(patch.copy && { copy }),
          ...(patch.start !== undefined && { relationshipStart: calendarDate(patch.start) }),
        },
      });
      if (!updated.count) return null;
      for (const slot of editableHomeImages) {
        const image = patch.images?.[slot];
        if (image === undefined) continue;
        if (!image) {
          await tx.homeImage.deleteMany({ where: { slot } });
          continue;
        }
        const alt = image.alt.trim();
        await tx.homeImage.upsert({
          where: { slot },
          create: { slot, assetId: image.id, alt: slot === "ending" ? "" : alt },
          update: { assetId: image.id, ...(slot === "ending" ? {} : { alt }) },
        });
      }
      await tx.storyAudit.create({
        data: { actorId: session.user.id, action: "UPDATED", resource: "HOME", resourceId: "1" },
      });
      const latest = await tx.homeSettings.findUniqueOrThrow({ where: { id: 1 } });
      const images = await tx.homeImage.findMany({ where: { slot: { in: [...editableHomeImages] } } });
      return { status: "saved", latest: { ...homeTextRevision(latest), images: homeImageValues(homePhotos(images)) } };
    });
    if (saved?.status === "saved") {
      revalidatePath("/");
      revalidatePath("/manage/home");
    }
    return saved ?? {
      status: "stale",
      latest: await readHomeEditRevision(),
    };
  } catch (error) {
    failed(error, "save-home-text");
    return { status: "failed" };
  }
}

const profileAssets = ["portraitId", "detailImage1Id", "detailImage2Id"] as const;
type ProfileWrite = Omit<ProfilePatch, "visibility"> & {
  detailImage1Id?: string | null;
  detailImage2Id?: string | null;
  visibility?: ProfilePatch["visibility"];
  publicFields?: string[];
};
type ProfileResult =
  | { status: "saved" | "stale"; latest: ProfileRevision }
  | { status: "unusable" | "duplicate" | "detailImages" | "invalid" | "failed" | "expired" };

async function writeStoryProfile(ownerId: string, revision: number, patch: ProfileWrite, replay = false): Promise<ProfileResult> {
  const db = getPrisma();
  const { visibility, publicFields, ...fields } = patch;
  const mode = (row: Parameters<typeof profileRevision>[0]): ProfileResult => {
    const latest = profileRevision(row);
    const saved = replay && latest.version > revision &&
      Object.entries(fields).every(([key, value]) => Reflect.get(latest, key) === value) &&
      Object.entries(visibility ?? {}).every(([key, enabled]) =>
        latest.publicFields.some((field) => field === key) === enabled);
    return { status: saved ? "saved" : "stale", latest };
  };

  try {
    const result = await db.$transaction(async (tx): Promise<ProfileResult | null> => {
      const current = await tx.storyProfile.findUnique({ where: { userId: ownerId } });
      if ((current?.version ?? 0) !== revision) return mode(current);
      const visible = new Set(publicFields ?? current?.publicFields);
      for (const [field, enabled] of Object.entries(visibility ?? {})) {
        if (enabled) visible.add(field);
        else visible.delete(field);
      }
      const next = profileRevision(current);
      Object.assign(next, fields);
      const ids = profileAssets.flatMap((field) => next[field] ? [next[field]] : []);
      if (visible.has("detailImages") && (!next.detailImage1Id || !next.detailImage2Id))
        return { status: "detailImages" };
      if (ids.length && (!replay || Object.hasOwn(fields, "portraitId") || visibility?.detailImages)) {
        if (new Set(ids).size !== ids.length) return { status: "duplicate" };
        if (!(await usableAssets(tx, ids, ownerId, false))) return { status: "unusable" };
        const photos = await tx.mediaAsset.findMany({ where: { id: { in: ids } }, select: { id: true, etag: true } });
        if (new Set(photos.map(({ id, etag }) => etag ?? id)).size !== photos.length)
          return { status: "duplicate" };
      }
      const flags = visibility || publicFields ? { publicFields: [...visible] } : {};
      const update = { ...fields, ...flags };
      if (current) {
        const saved = await tx.storyProfile.updateMany({
          where: { userId: ownerId, version: revision },
          data: { ...update, version: { increment: 1 } },
        });
        if (!saved.count) return null;
      } else {
        await tx.storyProfile.create({ data: { ...update, userId: ownerId, version: 1 } });
      }
      await tx.storyAudit.create({
        data: { actorId: ownerId, action: "UPDATED", resource: "STORY_PROFILE", resourceId: ownerId },
      });
      next.publicFields = profileFields.filter((field) => visible.has(field));
      return { status: "saved", latest: { ...next, version: revision + 1 } };
    });
    return result ?? mode(await db.storyProfile.findUnique({ where: { userId: ownerId } }));
  } catch (error) {
    if (failed(error, "save-story-profile").status === "stale") {
      try {
        return mode(await db.storyProfile.findUnique({ where: { userId: ownerId } }));
      } catch (readError) {
        failed(readError, "read-story-profile-after-conflict");
      }
    }
    return { status: "failed" };
  }
}

export async function saveStoryProfile(_state: StoryFormState, form: FormData): Promise<StoryFormState> {
  const { user } = await requireOwner();
  const result = z.object({
    version, ...profileTextShape,
    portraitId: nullableAsset, detailImage1Id: nullableAsset, detailImage2Id: nullableAsset,
    publicFields: z.array(z.enum(profileFields)).max(profileFields.length),
  }).safeParse({
    ...Object.fromEntries(form),
    ...Object.fromEntries(profileTextFields.map((key) => {
      const value = form.get(key);
      return [key, typeof value === "string" ? value.trim() : value];
    })),
    publicFields: form.getAll("publicFields"),
  });
  if (!result.success) return { status: "invalid", field: String(result.error.issues[0]?.path[0] ?? "") };
  const { version: revision, ...patch } = result.data;
  const saved = await writeStoryProfile(user.id, revision, patch);
  if (saved.status === "duplicate" || saved.status === "detailImages") return { status: "invalid", field: "detailImages" };
  if (saved.status === "unusable" || saved.status === "expired") return { status: "invalid" };
  if (saved.status !== "saved") return { status: saved.status };
  revalidatePath("/");
  revalidatePath("/manage/profile/story");
  return { status: "saved", version: saved.latest.version, href: "/manage/profile" };
}

export async function saveHomeProfile(input: unknown): Promise<ProfileResult> {
  const session = await getOwnerSession();
  if (session?.user.mustChangePassword !== false) return { status: "expired" };
  const result = z.strictObject({
    ownerId: z.string(), version: z.number().int().nonnegative(), patch: profilePatchSchema,
  }).safeParse(input);
  if (!result.success) return { status: "invalid" };
  if (result.data.ownerId !== session.user.id) return { status: "expired" };
  const { version: revision, patch } = result.data;
  for (const field of profileTextFields) {
    if (patch[field] !== undefined) patch[field] = patch[field].trim();
  }
  if (!Object.keys(patch).length || (Object.keys(patch).length === 1 && patch.visibility && !Object.keys(patch.visibility).length))
    return { status: "invalid" };
  try {
    const saved = await writeStoryProfile(session.user.id, revision, patch, true);
    if (saved.status === "saved") {
      revalidatePath("/");
      revalidatePath("/manage/profile/story");
    }
    return saved;
  } catch {
    return { status: "failed" };
  }
}

type MemoryWriteResult =
  | { status: "saved" | "stale"; latest: EditableMemory }
  | { status: "archived" | "invalid" | "failed" | "expired" }
  | { status: "unusable"; assetId: string };

type MemoryWrite = { id: string; revision: number; values: MemoryValues };

async function writeMemory(ownerId: string, { id, revision, values }: MemoryWrite, replay = false): Promise<MemoryWriteResult> {
  const { date: occurredOn, visibility, images, location, ...text } = values;
  const ids = images.map(({ assetId }) => assetId);
  if (new Set(ids).size !== ids.length) return { status: "invalid" };
  const db = getPrisma();
  const interpret = (row: Prisma.MemoryGetPayload<{ select: typeof editableMemorySelect }>): MemoryWriteResult => {
    if (row.archivedAt) return { status: "archived" };
    const latest = editableMemory(row);
    const alreadyWritten = replay && row.version === revision + 1 &&
      (revision > 0 || row.createdById === ownerId) && sameMemory(latest, values);
    return { status: alreadyWritten ? "saved" : "stale", latest };
  };
  try {
    const result = await db.$transaction(async (tx): Promise<MemoryWriteResult | null> => {
      const validateImages = async (): Promise<MemoryWriteResult | null> => {
        if (await usableAssets(tx, ids, ownerId, true)) return null;
        if (!replay) return { status: "invalid" };
        for (const assetId of ids) {
          if (!(await usableAssets(tx, [assetId], ownerId, true))) return { status: "unusable", assetId };
        }
        return { status: "invalid" };
      };
      if (!replay) {
        const invalid = await validateImages();
        if (invalid) return invalid;
      }
      const current = await tx.memory.findUnique({ where: { id }, select: editableMemorySelect });
      if (current && (current.archivedAt || current.version !== revision)) return interpret(current);
      if (!current && revision !== 0) return { status: "archived" };
      if (replay) {
        const invalid = await validateImages();
        if (invalid) return invalid;
      }
      const fields = {
        ...text, location: location || null, occurredOn: calendarDate(occurredOn),
        publishedAt: visibility === "public" ? current?.publishedAt ?? new Date() : null,
      };
      if (!current) {
        await tx.memory.create({ data: { ...fields, id, createdById: ownerId, version: 1 } });
      } else {
        const updated = await tx.memory.updateMany({
          where: { id, version: revision, archivedAt: null },
          data: { ...fields, version: { increment: 1 } },
        });
        if (!updated.count) return null;
        await tx.memoryImage.deleteMany({ where: { memoryId: id } });
      }
      if (images.length) await tx.memoryImage.createMany({
        data: images.map((image, position) => ({ ...image, memoryId: id, position })),
      });
      const action = visibility === "public" && !current?.publishedAt ? "PUBLISHED"
        : visibility === "draft" && current?.publishedAt ? "UNPUBLISHED" : current ? "UPDATED" : "CREATED";
      await tx.storyAudit.create({ data: { actorId: ownerId, action, resource: "MEMORY", resourceId: id } });
      return { status: "saved", latest: { ...values, id, version: revision + 1 } };
    });
    if (result) return result;
  } catch (error) {
    if (failed(error, "save-memory").status !== "stale") return { status: "failed" };
  }
  const row = await db.memory.findUnique({ where: { id }, select: editableMemorySelect });
  return row ? interpret(row) : { status: "archived" };
}

function revalidateMemories() {
  revalidatePath("/");
  revalidatePath("/manage/memories");
}

async function stashMemory(ownerId: string, id: string, revision: number) {
  return getPrisma().$transaction(async (tx) => {
    const result = await tx.memory.updateMany({
      where: { id, version: revision, archivedAt: null },
      data: { archivedAt: new Date(), version: { increment: 1 } },
    });
    if (!result.count) return false;
    await tx.storyAudit.create({
      data: { actorId: ownerId, action: "ARCHIVED", resource: "MEMORY", resourceId: id },
    });
    return true;
  });
}

export async function saveMemory(_state: StoryFormState, form: FormData): Promise<StoryFormState> {
  const { user } = await requireOwner();
  const result = memoryValues.extend({ id: z.uuid(), version, images: z.array(imageInput) }).strip()
    .safeParse({ ...Object.fromEntries(form), images: jsonInput(form, "images") });
  if (!result.success) return { status: "invalid", field: String(result.error.issues[0]?.path[0] ?? "") };
  const { id, version: revision, ...values } = result.data;
  if (new Set(values.images.map(({ assetId }) => assetId)).size !== values.images.length)
    return { status: "invalid", field: "images" };
  try {
    const response = await writeMemory(user.id, { id, revision, values });
    if (response.status === "saved") {
      revalidateMemories();
      return { status: "saved", version: response.latest.version, href: "/manage/memories" };
    }
    return { status: response.status === "unusable" ? "invalid" : response.status === "archived" ? "stale"
      : response.status === "expired" ? "failed" : response.status };
  } catch (error) {
    return failed(error, "save-memory");
  }
}

export async function archiveMemory(_state: StoryFormState, form: FormData): Promise<StoryFormState> {
  const { user } = await requireOwner();
  const result = z.object({ id: z.uuid(), version }).safeParse(Object.fromEntries(form));
  if (!result.success) return { status: "invalid" };
  try {
    if (!(await stashMemory(user.id, result.data.id, result.data.version))) return { status: "stale" };
    revalidateMemories();
    return { status: "saved", href: "/manage/memories" };
  } catch (error) {
    return failed(error, "archive-memory");
  }
}

const memoryIdentity = { ownerId: z.string().min(1), id: z.uuid(), revision: z.number().int().nonnegative() };
const homeMemoryInput = z.discriminatedUnion("operation", [
  z.strictObject({ ...memoryIdentity, operation: z.literal("write"), values: memoryValues }),
  z.strictObject({ ...memoryIdentity, operation: z.literal("archive") }),
]);

export async function saveHomeMemory(input: unknown): Promise<MemoryWriteResult | { status: "removed" }> {
  try {
    const session = await getOwnerSession();
    if (session?.user.mustChangePassword !== false) return { status: "expired" };
    const parsed = homeMemoryInput.safeParse(input);
    if (!parsed.success) return { status: "invalid" };
    const request = parsed.data;
    if (request.ownerId !== session.user.id) return { status: "expired" };
    if (request.operation === "write") {
      const result = await writeMemory(session.user.id, request, true);
      if (result.status === "saved") revalidateMemories();
      return result;
    }
    if (await stashMemory(session.user.id, request.id, request.revision)) {
      revalidateMemories();
      return { status: "removed" };
    }
    const row = await getPrisma().memory.findUnique({ where: { id: request.id }, select: editableMemorySelect });
    return row && !row.archivedAt ? { status: "stale", latest: editableMemory(row) } : { status: "removed" };
  } catch (error) {
    failed(error, "save-home-memory");
    return { status: "failed" };
  }
}
