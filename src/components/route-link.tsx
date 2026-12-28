"use client";

import Link, { useLinkStatus } from "next/link";
import { useState, type ComponentProps } from "react";
import { isSameDocument, useScreenLoading } from "./loading-screen";

function PendingNavigation({ leavesDocument }: { leavesDocument: boolean }) {
  const { pending } = useLinkStatus();
  useScreenLoading(leavesDocument && pending);
  return null;
}

export default function RouteLink({
  children,
  onClick,
  ...props
}: ComponentProps<typeof Link>) {
  const [leavesDocument, setLeavesDocument] = useState(false);

  return (
    <Link
      {...props}
      onClick={(event) => {
        onClick?.(event);
        const link = event.currentTarget;
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          (link.target && link.target !== "_self") ||
          link.hasAttribute("download")
        ) return;
        setLeavesDocument(!isSameDocument(link.href));
      }}
    >
      {children}
      <PendingNavigation leavesDocument={leavesDocument} />
    </Link>
  );
}
