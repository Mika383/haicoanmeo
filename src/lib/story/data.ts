import "server-only";

import { cache } from "react";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import {
  asCalendarDate,
  calendarDate,
  homeCopySlots,
  homeImageSlots,
  zodiacKey,
  type HomeCopySlot,
  type HomeImageSlot,
  type MemoryDetail,
  type ProfileCard,
  type ProfileField,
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

export function storyPhoto(id: string, alt = "", width = 800): StoryPhoto {
  return { id, alt, url: `/api/v1/story/media/${id}?w=${width}` };
}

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

export const readHomeImages = cache(async () => {
  const images = await getPrisma().homeImage.findMany({
    select: { slot: true, assetId: true, alt: true },
  });
  const photos: Partial<Record<HomeImageSlot, StoryPhoto>> = {};
  for (const key of homeImageSlots) {
    const image = images.find((entry) => entry.slot === key);
    if (image)
      photos[key] = storyPhoto(
        image.assetId,
        image.alt ?? "",
        key === "cover" || key === "ending" ? 1600 : 800,
      );
  }
  return photos;
});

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

export async function readHomeSettings() {
  const [settings, photos] = await Promise.all([
    getPrisma().homeSettings.findUniqueOrThrow({ where: { id: 1 } }),
    readHomeImages(),
  ]);
  return { ...homeTextRevision(settings), photos };
}

export async function readProfileCards(
  viewerId?: string,
): Promise<ProfileCard[]> {
  const people = await getPrisma().user.findMany({
    orderBy: { ownerSlot: "asc" },
    select: {
      id: true,
      ownerSlot: true,
      name: true,
      gender: true,
      dateOfBirth: true,
      storyProfile: {
        select: {
          displayName: true,
          intro: true,
          portraitId: true,
          detailImage1Id: true,
          detailImage2Id: true,
          publicFields: true,
          interests: true,
          favoriteSong: true,
          favoriteArtist: true,
          favoriteMovie: true,
          favoriteFood: true,
        },
      },
    },
  });
  return people.map((person) => {
    const profile = person.storyProfile;
    const name =
      profile?.displayName || person.name.trim().split(/\s+/).at(-1) || "";
    const canSee = (field: ProfileField) =>
      viewerId === person.id || profile?.publicFields.includes(field) === true;
    const dob = person.dateOfBirth ? asCalendarDate(person.dateOfBirth) : "";
    const values = {
      fullName: person.name,
      gender: person.gender,
      dateOfBirth: dob,
      zodiac: dob ? zodiacKey(dob) : null,
      interests: profile?.interests,
      favoriteSong: profile?.favoriteSong,
      favoriteArtist: profile?.favoriteArtist,
      favoriteMovie: profile?.favoriteMovie,
      favoriteFood: profile?.favoriteFood,
    };
    const details: ProfileCard["details"] = {};
    for (const key of Object.keys(values) as (keyof typeof values)[]) {
      const value = values[key];
      if (value && canSee(key)) details[key] = value;
    }
    const photos = canSee("detailImages")
      ? [profile?.detailImage1Id, profile?.detailImage2Id].flatMap((id) =>
          id ? [storyPhoto(id, name, 1200)] : [],
        )
      : [];
    return {
      slot: person.ownerSlot,
      name,
      intro: profile?.intro ?? "",
      details,
      photos,
      portrait: profile?.portraitId
        ? storyPhoto(profile.portraitId, name)
        : null,
    };
  });
}
