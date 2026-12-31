import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DuskPreview } from "./preview";
import "@/components/story/story.css";
import "@/components/story/night-room/dusk-transition.css";
import "./preview.css";

export const metadata: Metadata = {
  title: "Bản mẫu hoàng hôn",
  robots: { index: false, follow: false },
};

export default function DuskPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <DuskPreview />;
}
