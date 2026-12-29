import "server-only";

import { cache } from "react";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import type { EditableMemory } from "./memory-values";
import { profileCard, profileRevision, type OwnerProfile } from "./profile-values";
import {
  asCalendarDate,
  calendarDate,
  homeCopySlots,
  homeImageSlots,
  homeImageValues,
  homePhoto,
  storyPhoto,
  zodiacKey,
  type HomeCopySlot,
  type HomeImageSlot,
  type MemoryDetail,
  type StoryPhoto,
  type TimelineItem,
  type TimelinePage,
} from "./fields";

const cursorSchema = z.object({ date: z.iso.date(), id: z.uuid() });
const pageSize = 12;
export const publishedMemory = {
  archivedAt: null,
  publishedAt: { not: null },
} satisfies Prisma.MemoryWhereInput;

export function sharedMediaFilter() {
  return {
    OR: [
      { homeImages: { some: {} } },
      { memoryImages: { some: { memory: { archivedAt: null } } } },
    ],
  } satisfies Prisma.MediaAssetWhereInput;
}

export function visibleMediaFilter(
  ownerId?: string,
): Prisma.MediaAssetWhereInput {
  return {
    readyAt: { not: null },
    OR: [
      { homeImages: { some: {} } },
      { portraits: { some: {} } },
      { detailImages1: { some: { publicFields: { has: "detailImages" } } } },
      { detailImages2: { some: { publicFields: { has: "detailImages" } } } },
      { memoryImages: { some: { memory: publishedMemory } } },
      ...(ownerId ? [{ uploadedById: ownerId }, sharedMediaFilter()] : []),
    ],
  };
}

export { storyPhoto } from "./fields";

function decodeCursor(cursor: string | undefined) {
  if (!cursor || cursor.length > 150) return null;
  try {
    const value: unknown = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8"),
    );
    const parsed = cursorSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

type MemorySummary = {
  id: string;
  occurredOn: Date;
  title: string;
  summary: string;
  images: { assetId: string; alt: string | null }[];
};
function memorySummary(row: MemorySummary): TimelineItem {
  const cover = row.images[0];
  return {
    id: row.id,
    date: asCalendarDate(row.occurredOn),
    title: row.title,
    summary: row.summary,
    cover: cover
      ? storyPhoto(cover.assetId, cover.alt ?? row.title, 480)
      : null,
  };
}

export async function findMemories(
  cursor: string | undefined,
  management: boolean,
) {
  const after = decodeCursor(cursor);
  const cutoff = after ? calendarDate(after.date) : null;
  const rows = await getPrisma().memory.findMany({
    where: {
      ...(management ? { archivedAt: null } : publishedMemory),
      ...(cutoff && after
        ? {
            OR: [
              { occurredOn: { gt: cutoff } },
              { occurredOn: cutoff, id: { gt: after.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ occurredOn: "asc" }, { id: "asc" }],
    take: pageSize + 1,
    select: {
      id: true,
      occurredOn: true,
      title: true,
      summary: true,
      publishedAt: true,
      images: {
        orderBy: { position: "asc" },
        take: 1,
        select: { assetId: true, alt: true },
      },
    },
  });
  const last = rows.length > pageSize ? rows[pageSize - 1] : undefined;
  return {
    rows: rows.slice(0, pageSize),
    nextCursor: last
      ? Buffer.from(
          JSON.stringify({
            date: asCalendarDate(last.occurredOn),
            id: last.id,
          }),
        ).toString("base64url")
      : null,
  };
}

export async function publicTimeline(cursor?: string): Promise<TimelinePage> {
  const { rows, nextCursor } = await findMemories(cursor, false);
  return { items: rows.map(memorySummary), nextCursor };
}

export async function publicMemory(id: string): Promise<MemoryDetail | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const memory = await getPrisma().memory.findFirst({
    where: { id, ...publishedMemory },
    select: {
      id: true,
      title: true,
      summary: true,
      occurredOn: true,
      body: true,
      location: true,
      images: {
        orderBy: { position: "asc" },
        select: { assetId: true, alt: true },
      },
    },
  });
  if (!memory) return null;
  return {
    ...memorySummary(memory),
    body: memory.body,
    location: memory.location,
    photos: memory.images.map((image) =>
      storyPhoto(image.assetId, image.alt ?? memory.title, 1200),
    ),
  };
}

export const editableMemorySelect = {
  id: true, version: true, title: true, summary: true, body: true,
  location: true, occurredOn: true, publishedAt: true, archivedAt: true, createdById: true,
  images: { orderBy: { position: "asc" }, select: { assetId: true, alt: true } },
} as const satisfies Prisma.MemorySelect;

export function editableMemory(row: Prisma.MemoryGetPayload<{ select: typeof editableMemorySelect }>): EditableMemory {
  return {
    id: row.id, version: row.version, title: row.title, summary: row.summary, body: row.body,
    location: row.location ?? "", date: asCalendarDate(row.occurredOn),
    visibility: row.publishedAt ? "public" : "draft",
    images: row.images.map(({ assetId, alt }) => ({ assetId, alt: alt ?? "" })),
  };
}

export async function editMemoryIndex() {
  const rows = await getPrisma().memory.findMany({
    where: { archivedAt: null },
    orderBy: [{ occurredOn: "asc" }, { id: "asc" }],
    select: { id: true, occurredOn: true, publishedAt: true },
  });
  return rows.map((row) => ({
    id: row.id, date: asCalendarDate(row.occurredOn),
    visibility: row.publishedAt ? "public" as const : "draft" as const,
  }));
}

export async function editMemoryPage(ids: string[]) {
  const rows = await getPrisma().memory.findMany({
    where: { id: { in: ids }, archivedAt: null },
    select: editableMemorySelect,
  });
  return rows.map(editableMemory);
}

const homePhotoSelect = { slot: true, assetId: true, alt: true } as const;

export function homePhotos(images: { slot: string; assetId: string; alt: string | null }[]) {
  const photos: Partial<Record<HomeImageSlot, StoryPhoto>> = {};
  for (const key of homeImageSlots) {
    const image = images.find((entry) => entry.slot === key);
    if (image)
      photos[key] = homePhoto(key, { id: image.assetId, alt: image.alt ?? "" });
  }
  return photos;
}

async function queryHomeImages() {
  return homePhotos(await getPrisma().homeImage.findMany({ select: homePhotoSelect }));
}

export const readHomeImages = cache(queryHomeImages);

export function homeTextRevision(settings: {
  version: number;
  counterPublic: boolean;
  relationshipStart: Date | null;
  copy: unknown;
}) {
  const copy: Partial<Record<HomeCopySlot, string>> = {};
  if (
    settings.copy &&
    typeof settings.copy === "object" &&
    !Array.isArray(settings.copy)
  ) {
    for (const key of homeCopySlots) {
      const value = key in settings.copy ? Reflect.get(settings.copy, key) : undefined;
      if (typeof value === "string" && value) copy[key] = value;
    }
  }
  return {
    version: settings.version,
    counterPublic: settings.counterPublic,
    start: settings.relationshipStart
      ? asCalendarDate(settings.relationshipStart)
      : "",
    copy,
  };
}

export async function readHomeSettings(forEditing = false) {
  const settingsRead = getPrisma().homeSettings.findUniqueOrThrow({ where: { id: 1 } });
  // An editor must never pair a newer version with older images, including
  // an image read that the site header may already have cached.
  const [settings, photos] = forEditing
    ? [await settingsRead, await queryHomeImages()] as const
    : await Promise.all([settingsRead, readHomeImages()]);
  return { ...homeTextRevision(settings), photos };
}

export async function readHomeEditRevision() {
  const { photos, ...revision } = await readHomeSettings(true);
  return { ...revision, images: homeImageValues(photos) };
}

export async function readHomeProfiles(viewerId?: string) {
  const people = await getPrisma().user.findMany({
    orderBy: { ownerSlot: "asc" },
    select: {
      id: true, ownerSlot: true, name: true, gender: true, dateOfBirth: true,
      storyProfile: { select: {
        displayName: true, intro: true, portraitId: true, detailImage1Id: true, detailImage2Id: true,
        publicFields: true, interests: true, favoriteSong: true, favoriteArtist: true,
        favoriteMovie: true, favoriteFood: true, version: Boolean(viewerId),
      } },
    },
  });
  let ownerProfile: OwnerProfile | undefined;
  const cards = people.map((person) => {
    const dob = person.dateOfBirth ? asCalendarDate(person.dateOfBirth) : "";
    const account = {
      slot: person.ownerSlot,
      fallbackName: person.name.trim().split(/\s+/).at(-1) || "",
      details: {
        fullName: person.name, gender: person.gender ?? undefined,
        dateOfBirth: dob || undefined, zodiac: dob ? zodiacKey(dob) : undefined,
      },
    };
    const row = person.storyProfile;
    const revision = profileRevision(row ? { ...row, version: row.version ?? 0 } : null);
    if (viewerId === person.id) ownerProfile = { account, revision };
    return profileCard(account, revision);
  });
  return { cards, ownerProfile };
}
