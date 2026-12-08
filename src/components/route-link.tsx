"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import styles from "./route-status.module.css";

function PendingHint() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span aria-hidden="true" className={styles.linkPending} />
  ) : null;
}

export default function RouteLink({
  children,
  className,
  ...props
}: ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      className={className ? `relative ${className}` : "relative"}
    >
      {children}
      <PendingHint />
    </Link>
  );
}
