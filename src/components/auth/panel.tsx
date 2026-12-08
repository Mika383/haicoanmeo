import type { ReactNode } from "react";
import styles from "./panel.module.css";

export function AuthPanel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <div className={styles.panel}>
        <header className="space-y-3">
          <h1 className={styles.title}>{title}</h1>
          {description && (
            <p className="text-sm text-muted-foreground">{description}</p>
          )}
        </header>
        {children}
      </div>
    </main>
  );
}
