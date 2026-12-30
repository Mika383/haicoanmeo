import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NightRoomPreview } from "./preview";

export const dynamic = "force-static";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function NightRoomPage() {
  // Keep the production rejection ahead of request-time work and streaming.
  if (process.env.NODE_ENV !== "development") notFound();
  return <NightRoomPreview />;
}
