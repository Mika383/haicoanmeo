import { getTranslations } from "next-intl/server";
import { SiteNavbar } from "@/components/site-navbar";
import { getOwnerSession } from "@/lib/auth/server";
import { readHomeImages } from "@/lib/story/data";

export async function SiteHeader({
  inOpening = false,
}: {
  inOpening?: boolean;
}) {
  const [t, session, photos] = await Promise.all([
    getTranslations(),
    getOwnerSession().catch(() => {
      console.warn(
        JSON.stringify({
          level: "warn",
          source: "site-header",
          operation: "read-session",
        }),
      );
      return null;
    }),
    readHomeImages().catch(() => {
      console.warn(
        JSON.stringify({
          level: "warn",
          source: "site-header",
          operation: "read-brand",
        }),
      );
      return null;
    }),
  ]);

  const account = !session
    ? { href: "/login", label: t("auth.signIn") }
    : session.user.mustChangePassword === false
      ? { href: "/manage/home", label: t("story.manage") }
      : { href: "/first-login", label: t("auth.firstLogin") };

  return (
    <SiteNavbar
      icon={photos?.logoIcon?.url}
      wordmark={photos?.logoWordmark?.url}
      account={account}
      signedIn={Boolean(session)}
      inOpening={inOpening}
    />
  );
}
