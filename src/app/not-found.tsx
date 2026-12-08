import { getTranslations } from "next-intl/server";
import RouteLink from "@/components/route-link";
import { RouteStatus } from "@/components/route-status";
import styles from "@/components/route-status.module.css";

export default async function NotFound() {
  const t = await getTranslations();
  return (
    <RouteStatus
      icon={<span className="text-sm font-semibold">404</span>}
      title={t("routeStatus.notFoundTitle")}
      description={t("routeStatus.notFoundDescription")}
      actions={
        <>
          <RouteLink href="/" className={styles.primary}>
            {t("routeStatus.home")}
          </RouteLink>
          <RouteLink href="/gallery">{t("story.gallery")}</RouteLink>
        </>
      }
    />
  );
}
