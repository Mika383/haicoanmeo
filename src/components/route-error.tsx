"use client";

import { CircleAlertIcon } from "lucide-react";
import { useTransition, type ReactNode } from "react";
import { LoadingInline } from "./loading-screen";
import { RouteStatus } from "./route-status";
import styles from "./route-status.module.css";

export function RouteError({
  retry,
  title,
  description,
  retryLabel,
  loadingLabel,
  homeLink,
}: {
  retry: () => void;
  title: string;
  description: string;
  retryLabel: string;
  loadingLabel: string;
  homeLink: ReactNode;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <RouteStatus
      icon={<CircleAlertIcon size={22} />}
      title={title}
      description={description}
      actions={
        <>
          <button
            type="button"
            className={styles.primary}
            disabled={pending}
            onClick={() => startTransition(retry)}
          >
            {pending ? <LoadingInline>{loadingLabel}</LoadingInline> : retryLabel}
          </button>
          {homeLink}
        </>
      }
    />
  );
}
