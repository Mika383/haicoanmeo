import type { z } from "zod";
import type { memoryValues } from "./form-values";

export type MemoryValues = z.infer<typeof memoryValues>;
export type MemoryIndexItem = Pick<MemoryValues, "date" | "visibility"> & { id: string };
export type EditableMemory = MemoryValues & { id: string; version: number };
export const memoryFields = ["title", "date", "visibility", "summary", "body", "location", "images"] as const;
export type MemoryField = (typeof memoryFields)[number];

export function sameMemoryField(first: MemoryValues, second: MemoryValues, field: MemoryField) {
  if (field === "images") {
    return first.images.length === second.images.length && first.images.every((item, index) =>
      item.assetId === second.images[index].assetId && item.alt.trim() === second.images[index].alt.trim(),
    );
  }
  return first[field].trim() === second[field].trim();
}

export function sameMemory(first: MemoryValues, second: MemoryValues) {
  return memoryFields.every((field) => sameMemoryField(first, second, field));
}
