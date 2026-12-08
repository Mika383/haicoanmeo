"use client";

import { useTranslations } from "next-intl";
import { RouteError } from "@/components/route-error";
import RouteLink from "@/components/route-link";

export default function ErrorPage({ retry }: { retry: () => void }) {
  const t = useTranslations("routeStatus");
  return (
    <RouteError
      retry={retry}
      title={t("errorTitle")}
      description={t("errorDescription")}
      retryLabel={t("retry")}
      loadingLabel={t("loading")}
      homeLink={<RouteLink href="/">{t("home")}</RouteLink>}
    />
  );
}
