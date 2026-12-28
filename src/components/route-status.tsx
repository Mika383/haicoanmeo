import type { ReactNode } from "react";
import styles from "./route-status.module.css";

export function RouteStatus({
  icon,
  title,
  description,
  actions,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <main className={styles.screen}>
      <div className={styles.panel}>
        <span aria-hidden="true" className={styles.mark}>
          {icon}
        </span>
        <div className={styles.copy}>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    </main>
  );
}
