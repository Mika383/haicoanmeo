"use client";

import { useTranslations } from "next-intl";
import { RouteStatus } from "./route-status";
import styles from "./route-status.module.css";

export default function RouteLoading() {
  const t = useTranslations("routeStatus");
  return (
    <RouteStatus
      icon={<span className={styles.spinner} />}
      title={t("loading")}
      loading
    />
  );
}
