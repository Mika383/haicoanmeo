import "server-only";

import { createHmac, randomUUID } from "node:crypto";
import { getPrisma } from "@/lib/prisma";

export function authDigest(value: string) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is missing");
  return createHmac("sha256", secret).update(value).digest("hex");
}

export async function takeAuthAttempt(
  scope: string,
  identifier: string,
  limit: number,
  windowMs: number,
) {
  const key = `app:${scope}:${authDigest(identifier)}`;
  const now = BigInt(Date.now());
  const cutoff = now - BigInt(windowMs);
  const [attempt] = await getPrisma().$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${randomUUID()}, ${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."lastRequest" <= ${cutoff} THEN 1
                     ELSE LEAST("RateLimit"."count", ${limit}) + 1 END,
      "lastRequest" = CASE WHEN "RateLimit"."lastRequest" <= ${cutoff} THEN ${now}
                           ELSE "RateLimit"."lastRequest" END
    RETURNING "count"
  `;
  return (attempt?.count ?? limit + 1) <= limit;
}
