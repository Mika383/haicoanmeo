"use client";

import { RouteError } from "@/components/route-error";
import styles from "@/components/route-status.module.css";
import { routeStatus } from "../../messages/en.json";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body className={styles.standalone}>
        <title>{routeStatus.errorTitle}</title>
        <RouteError
          retry={retry}
          title={routeStatus.errorTitle}
          description={routeStatus.errorDescription}
          retryLabel={routeStatus.retry}
          loadingLabel={routeStatus.loading}
          homeLink={
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- Reload the document to recover from a root layout error.
            <a href="/">{routeStatus.home}</a>
          }
        />
      </body>
    </html>
  );
}
