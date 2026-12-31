import { notFound } from "next/navigation";
import { HomePreview } from "./preview";
import "@/components/story/story.css";

export const metadata = { title: "Một ngày · Trang chính", robots: { index: false, follow: false } };

export default async function HomePage({ searchParams }: {
  searchParams: Promise<{ theme?: string; memories?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { theme, memories } = await searchParams;
  const count = ["0", "1", "5", "6", "40"].includes(memories ?? "") ? Number(memories) : 6;
  return <HomePreview count={count} theme={theme === "dark" ? "dark" : "light"} />;
}
