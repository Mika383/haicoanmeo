import type { HomeImageSlot } from "@/lib/story/fields";
import type { PhotoPreparation } from "./photo-preparation";

export const memoryPhotoPreparation = { aspectRatio: 360 / 255, responsive: true } satisfies PhotoPreparation;
export const portraitPreparation = { aspectRatio: 4 / 4.5 } satisfies PhotoPreparation;

export const homePhotoPreparation = {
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
