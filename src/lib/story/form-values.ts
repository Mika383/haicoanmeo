import { z } from "zod";
import { editableHomeImages, homeCopyLimit, homeCopySlots } from "./fields";

export const storyDate = z.iso.date().refine((value) => value >= "0100-01-01");
export const homeCopyValue = z.string().trim().max(homeCopyLimit);
export const homeCopyInput = z.partialRecord(z.enum(homeCopySlots), homeCopyValue);
export const homeImagesInput = z.partialRecord(z.enum(editableHomeImages),
  z.strictObject({ id: z.uuid(), alt: z.string().max(220) }).nullable(),
);

export const version = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().int().nonnegative());

export const imageInput = z.object({
  assetId: z.uuid(),
  alt: z.string().trim().max(220),
});

export const memoryValues = z.strictObject({
  title: z.string().trim().min(1).max(150),
  summary: z.string().trim().max(350),
  body: z.string().trim().max(25_000),
  location: z.string().trim().max(160),
  date: storyDate,
  visibility: z.enum(["draft", "public"]),
  images: z.array(imageInput.strict()),
});

export function jsonInput(form: FormData, field: string) {
  try {
    return JSON.parse(String(form.get(field) ?? "null")) as unknown;
  } catch {
    return null;
  }
}
