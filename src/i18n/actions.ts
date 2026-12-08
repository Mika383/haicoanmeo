"use server";

import { cookies } from "next/headers";
import { localeCookieName, localeSchema } from "./config";

export async function setLocale(formData: FormData) {
  const locale = localeSchema.safeParse(formData.get("locale"));

  if (!locale.success) {
    return;
  }

  const cookieStore = await cookies();
  cookieStore.set(localeCookieName, locale.data, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
