import { z } from "zod";

export const googleEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254));

export const loginIdentifierSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(254)
  .refine(
    (value) =>
      googleEmailSchema.safeParse(value).success ||
      /^[a-z0-9][a-z0-9_.-]{2,31}$/.test(value),
  );

export function internalAccountEmail(userId: string) {
  return `${userId}@accounts.haicoanmeo.invalid`;
}
