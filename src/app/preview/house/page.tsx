import { notFound } from "next/navigation";
import { HousePreview } from "@/components/story/house/preview";

export const metadata = { robots: { index: false, follow: false } };

export default function HousePage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <HousePreview />;
}
