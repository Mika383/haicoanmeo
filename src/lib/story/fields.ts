export const homeImageSlots = [
  "cover",
  "polaroid1",
  "polaroid2",
  "polaroid3",
  "ending",
  "logoIcon",
  "logoWordmark",
  "logoFull",
  "motif",
] as const;

export const homeCopySlots = [
  "welcome",
  "welcomeAccent",
  "about",
  "aboutAccent",
  "counter",
  "counterAccent",
  "timeline",
  "timelineAccent",
  "ending",
  "endingAccent",
  "endingNote",
  "thanks",
  "thanksAccent",
  "thanksNote",
] as const;

export const profileFields = [
  "fullName",
  "gender",
  "dateOfBirth",
  "zodiac",
  "interests",
  "favoriteSong",
  "favoriteArtist",
  "favoriteMovie",
  "favoriteFood",
  "detailImages",
] as const;

export type HomeImageSlot = (typeof homeImageSlots)[number];
export type HomeCopySlot = (typeof homeCopySlots)[number];
export const homeCopyLimit = 500;
export type HomeText = {
  copy: Partial<Record<HomeCopySlot, string>>;
  start: string;
};
export type HomeTextRevision = HomeText & { version: number; counterPublic: boolean };
export type HomeTextPatch = Partial<HomeText>;
export type ProfileField = (typeof profileFields)[number];
export type StoryPhoto = { id: string; alt: string; url: string };
export type ProfileCard = {
  slot: "FIRST" | "SECOND";
  name: string;
  intro: string;
  portrait: StoryPhoto | null;
  details: Partial<Record<Exclude<ProfileField, "detailImages">, string>>;
  photos: StoryPhoto[];
};
export type TimelineItem = {
  id: string;
  date: string;
  title: string;
  summary: string;
  cover: StoryPhoto | null;
};
export type TimelinePage = { items: TimelineItem[]; nextCursor: string | null };
export type MemoryDetail = TimelineItem & {
  body: string;
  location: string | null;
  photos: StoryPhoto[];
};

export const maxStoryImageBytes = 12 * 1024 * 1024;
export const storyUploadFormats = [
  "jpg",
  "jpeg",
  "png",
  "webp",
  "avif",
] as const;

export function asCalendarDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function calendarDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

export function zodiacKey(birthDate: string) {
  const month = Number(birthDate.slice(5, 7));
  const day = Number(birthDate.slice(8, 10));
  const boundaries = [20, 19, 21, 20, 21, 22, 23, 23, 23, 23, 22, 22];
  const signs = [
    "aquarius",
    "pisces",
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
  ];
  return signs[(month + (day < boundaries[month - 1] ? 10 : 11)) % 12];
}

export function elapsedCalendar(start: string, today: string) {
  const origin = calendarDate(start);
  const now = calendarDate(today);
  const anchor = (months: number) => {
    const year = origin.getUTCFullYear();
    const month = origin.getUTCMonth() + months;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return Date.UTC(year, month, Math.min(origin.getUTCDate(), lastDay));
  };
  let months = Math.max(
    0,
    (now.getUTCFullYear() - origin.getUTCFullYear()) * 12 +
      now.getUTCMonth() -
      origin.getUTCMonth(),
  );
  if (months && anchor(months) > now.valueOf()) months -= 1;
  return {
    years: Math.floor(months / 12),
    months: months % 12,
    days: Math.max(
      0,
      Math.round((now.valueOf() - anchor(months)) / 86_400_000),
    ),
  };
}
