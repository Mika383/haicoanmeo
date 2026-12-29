"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getOwnerSession, requireOwner } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";
import { localCalendarDate } from "@/lib/profile/fields";
import { homeTextRevision, sharedMediaFilter } from "./data";
import {
  calendarDate,
  homeCopySlots,
  homeImageSlots,
  profileFields,
  type HomeTextRevision,
} from "./fields";
import { homeCopyInput, homeCopyValue, imageInput, jsonInput, storyDate as date, version } from "./form-values";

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
const profileText = z.string().trim().max(300);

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
  | { status: "expired" | "invalid" | "failed" };

const homeTextPatch = z.strictObject({
  ownerId: z.string(),
  version: z.number().int().nonnegative(),
  copy: homeCopyInput.optional(),
  start: date.refine((value) => value <= localCalendarDate()).optional(),
}).refine(({ copy, start }) => start !== undefined || Boolean(Object.keys(copy ?? {}).length));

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
      if (current.version !== patch.version)
        return { status: "stale", latest: homeTextRevision(current) };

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
      await tx.storyAudit.create({
        data: { actorId: session.user.id, action: "UPDATED", resource: "HOME", resourceId: "1" },
      });
      const latest = await tx.homeSettings.findUniqueOrThrow({ where: { id: 1 } });
      return { status: "saved", latest: homeTextRevision(latest) };
    });
    if (saved?.status === "saved") {
      revalidatePath("/");
      revalidatePath("/manage/home");
    }
    return saved ?? {
      status: "stale",
      latest: homeTextRevision(await db.homeSettings.findUniqueOrThrow({ where: { id: 1 } })),
    };
  } catch (error) {
    failed(error, "save-home-text");
    return { status: "failed" };
  }
}

export async function saveStoryProfile(
  _state: StoryFormState,
  form: FormData,
): Promise<StoryFormState> {
  const { user } = await requireOwner();
  const result = z
    .object({
      version,
      displayName: z.string().trim().max(60),
      intro: z.string().trim().max(500),
      interests: profileText,
      favoriteSong: profileText,
      favoriteArtist: profileText,
      favoriteMovie: profileText,
      favoriteFood: profileText,
      portraitId: nullableAsset,
      detailImage1Id: nullableAsset,
      detailImage2Id: nullableAsset,
      publicFields: z.array(z.enum(profileFields)).max(profileFields.length),
    })
    .safeParse({
      ...Object.fromEntries(form),
      publicFields: form.getAll("publicFields"),
    });
  if (!result.success)
    return {
      status: "invalid",
      field: String(result.error.issues[0]?.path[0] ?? ""),
    };
  const { version: revision, ...profile } = result.data;
  const ids = [
    profile.portraitId,
    profile.detailImage1Id,
    profile.detailImage2Id,
  ].flatMap((id) => (id ? [id] : []));
  if (new Set(ids).size !== ids.length)
    return { status: "invalid", field: "detailImages" };
  if (
    profile.publicFields.includes("detailImages") &&
    (!profile.detailImage1Id || !profile.detailImage2Id)
  ) {
    return { status: "invalid", field: "detailImages" };
  }
  try {
    const status = await getPrisma().$transaction(
      async (tx): Promise<SavedStatus | "duplicate"> => {
        if (!(await usableAssets(tx, ids, user.id, false))) return "invalid";
        const photos = await tx.mediaAsset.findMany({
          where: { id: { in: ids } },
          select: { id: true, etag: true },
        });
        if (
          new Set(photos.map(({ id, etag }) => etag ?? id)).size !==
          photos.length
        )
          return "duplicate";
        const current = await tx.storyProfile.findUnique({
          where: { userId: user.id },
          select: { version: true },
        });
        if (!current) {
          if (revision !== 0) return "stale";
          await tx.storyProfile.create({
            data: { ...profile, userId: user.id, version: 1 },
          });
        } else {
          const updated = await tx.storyProfile.updateMany({
            where: { userId: user.id, version: revision },
            data: { ...profile, version: { increment: 1 } },
          });
          if (!updated.count) return "stale";
        }
        await tx.storyAudit.create({
          data: {
            actorId: user.id,
            action: "UPDATED",
            resource: "STORY_PROFILE",
            resourceId: user.id,
          },
        });
        return "saved";
      },
    );
    if (status === "duplicate")
      return { status: "invalid", field: "detailImages" };
    if (status !== "saved") return { status };
    revalidatePath("/");
    revalidatePath("/manage/profile/story");
    return { status, version: revision + 1, href: "/manage/profile" };
  } catch (error) {
    return failed(error, "save-story-profile");
  }
}

export async function saveMemory(
  _state: StoryFormState,
  form: FormData,
): Promise<StoryFormState> {
  const { user } = await requireOwner();
  const result = z
    .object({
      id: z.uuid(),
      version,
      title: z.string().trim().min(1).max(150),
      summary: z.string().trim().max(350),
      body: z.string().trim().max(25_000),
      location: z.string().trim().max(160),
      date,
      visibility: z.enum(["draft", "public"]),
      images: z.array(imageInput),
    })
    .safeParse({
      ...Object.fromEntries(form),
      images: jsonInput(form, "images"),
    });
  if (!result.success)
    return {
      status: "invalid",
      field: String(result.error.issues[0]?.path[0] ?? ""),
    };
  const {
    id,
    version: revision,
    title,
    summary,
    body,
    location,
    date: occurredOn,
    visibility,
    images,
  } = result.data;
  const ids = images.map((image) => image.assetId);
  if (new Set(ids).size !== ids.length)
    return { status: "invalid", field: "images" };
  try {
    const status = await getPrisma().$transaction(
      async (tx): Promise<SavedStatus> => {
        if (!(await usableAssets(tx, ids, user.id, true))) return "invalid";
        const current = await tx.memory.findUnique({
          where: { id },
          select: { archivedAt: true, publishedAt: true },
        });
        const fields = {
          title,
          summary,
          body,
          location: location || null,
          occurredOn: calendarDate(occurredOn),
          publishedAt:
            visibility === "public"
              ? (current?.publishedAt ?? new Date())
              : null,
        };
        if (!current) {
          if (revision !== 0) return "stale";
          await tx.memory.create({
            data: { ...fields, id, createdById: user.id, version: 1 },
          });
        } else {
          if (current.archivedAt) return "stale";
          const updated = await tx.memory.updateMany({
            where: { id, version: revision, archivedAt: null },
            data: { ...fields, version: { increment: 1 } },
          });
          if (!updated.count) return "stale";
          await tx.memoryImage.deleteMany({ where: { memoryId: id } });
        }
        if (images.length)
          await tx.memoryImage.createMany({
            data: images.map((image, position) => ({
              ...image,
              memoryId: id,
              position,
            })),
          });
        const action =
          visibility === "public" && !current?.publishedAt
            ? "PUBLISHED"
            : visibility === "draft" && current?.publishedAt
              ? "UNPUBLISHED"
              : current
                ? "UPDATED"
                : "CREATED";
        await tx.storyAudit.create({
          data: {
            actorId: user.id,
            action,
            resource: "MEMORY",
            resourceId: id,
          },
        });
        return "saved";
      },
    );
    if (status !== "saved") return { status };
    revalidatePath("/");
    revalidatePath("/manage/memories");
    return { status, version: revision + 1, href: "/manage/memories" };
  } catch (error) {
    return failed(error, "save-memory");
  }
}

export async function archiveMemory(
  _state: StoryFormState,
  form: FormData,
): Promise<StoryFormState> {
  const { user } = await requireOwner();
  const result = z
    .object({ id: z.uuid(), version })
    .safeParse(Object.fromEntries(form));
  if (!result.success) return { status: "invalid" };
  const { id, version: revision } = result.data;
  try {
    const updated = await getPrisma().$transaction(async (tx) => {
      const row = await tx.memory.updateMany({
        where: { id, version: revision, archivedAt: null },
        data: { archivedAt: new Date(), version: { increment: 1 } },
      });
      if (!row.count) return false;
      await tx.storyAudit.create({
        data: {
          actorId: user.id,
          action: "ARCHIVED",
          resource: "MEMORY",
          resourceId: id,
        },
      });
      return true;
    });
    if (!updated) return { status: "stale" };
    revalidatePath("/");
    revalidatePath("/manage/memories");
    return { status: "saved", href: "/manage/memories" };
  } catch (error) {
    return failed(error, "archive-memory");
  }
}
