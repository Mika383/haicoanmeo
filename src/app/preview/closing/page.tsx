import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClosingPreview } from "@/components/story/closing-scene/preview";
import { closingOptions } from "@/components/story/closing-scene/fixtures";
import "../../fonts.css";
import "@/components/story/closing-scene/closing.css";

export const metadata: Metadata = {
  title: "Bản mẫu album và lời kết",
  robots: { index: false, follow: false },
};

export default async function ClosingPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") query.set(key, value);
    else if (value?.length) query.set(key, value[0]);
  }
  return <ClosingPreview initialOptions={closingOptions(query)} />;
}
