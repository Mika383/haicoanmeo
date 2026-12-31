import type { AlbumCorners, AlbumPose, AlbumProjection } from "./album-camera";
import type { PaperCorners, ScreenPoint } from "../letter-scene/projection";
import type { rectangleOf } from "../night-room/camera";
import type { coverClip } from "../closing-scene/cover-clip";

export const acts = ["opening", "letter", "clock", "night", "desk", "curl", "closing"] as const;
export type HouseAct = typeof acts[number];
export type FutureHouseAct = HouseAct;
export type HouseRequest = {
  act: HouseAct; progress: number; width: number; height: number;
  time?: number; moving?: boolean; tug?: number;
  dpr: number; dark: boolean; low: boolean; album?: AlbumPose; albumCover?: boolean; homepage?: boolean;
};
export type HouseStats = {
  programs: number; textures: number; geometries: number; lastPaintMs: number;
  buildMs: Partial<Record<HouseAct, number>>; preparationMs: number;
};
export type HousePaint = {
  request: HouseRequest; revision: number; elapsed: number; ratio: number;
  points?: PaperCorners; pocketLip?: ScreenPoint[] | null; approach?: number; exposure?: number;
  /** Corners of the photo on the opening desk, while the letter camera moves. */
  openingCover?: PaperCorners;
  pageBounds?: ReturnType<typeof rectangleOf>; clip?: ReturnType<typeof coverClip>;
  sky?: { family: "desk" | "travel" | "sky"; visible: boolean; dark: boolean;
    cleared: boolean; hasSky: boolean; rollOut: boolean; letterAirCover: number };
  album?: AlbumProjection; printed?: boolean; coverLeaf?: AlbumCorners;
  stats: HouseStats;
};
export type HouseMessage =
  | { type: "start"; canvas: OffscreenCanvas; request: HouseRequest }
  | { type: "show"; request: HouseRequest; revision: number }
  | { type: "prefer"; act: HouseAct }
  | { type: "priority"; scrolling: boolean; hidden: boolean }
  | { type: "logo"; url: string }
  | { type: "print"; bitmap: ImageBitmap; key?: string }
  | { type: "retainPrints"; keys: string[] }
  | { type: "dispose" };
export type HouseReply =
  | { type: "paint"; paint: HousePaint }
  | { type: "progress"; value: number; ready: HouseAct[]; stats: HouseStats }
  | { type: "waiting"; act: HouseAct; revision: number }
  | { type: "fallback"; reason: string };
