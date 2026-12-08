import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import {
  defaultLocale,
  localeCookieName,
  localeSchema,
  timeZone,
} from "./config";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const savedLocale = localeSchema.safeParse(
    cookieStore.get(localeCookieName)?.value,
  );
  const locale = savedLocale.success ? savedLocale.data : defaultLocale;

  return {
    locale,
    timeZone,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
