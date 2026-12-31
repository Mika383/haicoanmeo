import { notFound } from "next/navigation";
import { HomePreview } from "./preview";
import "@/components/story/story.css";

export const metadata = { title: "Một ngày · Trang chính", robots: { index: false, follow: false } };

export default async function HomePage({ searchParams }: {
  searchParams: Promise<{ theme?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { theme } = await searchParams;
  return <HomePreview theme={theme === "dark" ? "dark" : "light"} />;
}
