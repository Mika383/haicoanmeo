import { z } from "zod";

export const version = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().int().nonnegative());

export const imageInput = z.object({
  assetId: z.uuid(),
  alt: z.string().trim().max(220),
});

export function jsonInput(form: FormData, field: string) {
  try {
    return JSON.parse(String(form.get(field) ?? "null")) as unknown;
  } catch {
    return null;
  }
}
