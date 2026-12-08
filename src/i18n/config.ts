import { z } from "zod";

export const locales = ["en", "vi"] as const;
export const localeSchema = z.enum(locales);
export const defaultLocale = "en";
export const localeCookieName = "haicoanmeo-locale";
export const timeZone = "Asia/Ho_Chi_Minh";
