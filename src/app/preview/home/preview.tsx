"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { NextIntlClientProvider } from "next-intl";
import { useTheme } from "next-themes";
import Link from "next/link";
import { StoryHomepage } from "@/components/story/homepage";
import type { ProfileCard, StoryPhoto, TimelinePage } from "@/lib/story/fields";
import en from "../../../../messages/en.json";
import vi from "../../../../messages/vi.json";

const photo = (id: string, url: string, alt: string): StoryPhoto => ({ id, url, alt });
const prints = [
  photo("fog", "/story/clock/print-fog.webp", "Một chiều đi dạo"),
  photo("lake", "/story/clock/print-lake.webp", "Ngày trời dịu"),
  photo("path", "/story/clock/print-path.webp", "Trên đường về"),
];
const people: ProfileCard[] = [
  { slot: "FIRST", name: "Hân Thư", intro: "Tớ thích những buổi trưa có nắng, những trang sách còn mở và những tấm ảnh chụp lúc chẳng ai kịp tạo dáng. Hải thường là người đứng sau máy ảnh. Còn tớ thì hay kéo cậu ấy dừng lại, để nghe một bài hát hay nhìn nắng rơi qua tán lá.", portrait: photo("han", "/story/house/letter/han.webp", "Hân giữa nắng chiều"), details: {}, photos: [] },
  { slot: "SECOND", name: "Hải", intro: "Tớ hay giữ lại những chuyện rất nhỏ. Một chiếc vé cũ, một quán quen, hay lần Hân kéo tớ dừng lại chỉ để nhìn nắng rơi qua tán lá. Những ngày bên nhau cứ lặng lẽ thành một cuốn album, để mỗi lần mở lại là một lần được về nhà.", portrait: photo("hai", "/story/house/letter/hai.webp", "Hải bên bờ cỏ trong sương"), details: {}, photos: [] },
];
function previewMemories(count: number): TimelinePage {
  const titles = ["Lần đầu gặp nhau", "Một chiều bên hồ", "Chuyến đi đầu tiên", "Con đường quen",
    "Mùa mưa cùng nhau", "Ngày trở về, khi cả hai đã đi qua hết những con đường nhỏ quanh thành phố"];
  const summary = "Một ngày bình thường, có hai đứa ở cạnh nhau. Mình giữ lại chút nắng và câu chuyện nhỏ ấy trong album.";
  return {
    items: Array.from({ length: count }, (_, index) => ({
      id: `preview-memory-${index + 1}`, date: `2025-${String(index % 11 + 2).padStart(2, "0")}-09`,
      title: titles[index % titles.length], summary: index % 6 === 4 ? "" : index % 6 === 5 ? Array<string>(5).fill(summary).join(" ") : summary,
      cover: index % 6 === 4 ? null : index % 6 === 2 ? people[0].portrait : prints[index % prints.length],
    })), nextCursor: null,
  };
}

const subscribeThemeMount = () => () => {};
const clientMounted = () => true;
const serverMounted = () => false;

export function HomePreview({ theme, count }: { theme: "light" | "dark"; count: number }) {
  const { timeline, details } = useMemo(() => {
    const timeline = previewMemories(count);
    const details = timeline.items.map(item => ({ ...item, body: item.summary, location: null, photos: item.cover ? [item.cover] : [] }));
    return { timeline, details };
  }, [count]);
  const { setTheme, resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribeThemeMount, clientMounted, serverMounted);
  const dark = mounted ? resolvedTheme === "dark" : theme === "dark";
  const [locale, setLocale] = useState<"vi" | "en">("vi");
  const appliedTheme = useRef<string | null>(null);
  useEffect(() => {
    if (appliedTheme.current === theme) return;
    appliedTheme.current = theme;
    setTheme(theme);
  }, [setTheme, theme]);
  const navbar = <nav className="site-bar" aria-label="Preview" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20, padding: "16px 28px" }}>
    <a href="#about-us">Hai Con Mèo</a>
    <div style={{ display: "flex", gap: 18 }}>
      <button type="button" onClick={() => setLocale(locale === "vi" ? "en" : "vi")}>{locale === "vi" ? "English" : "Tiếng Việt"}</button>
      <button type="button" onClick={() => setTheme(dark ? "light" : "dark")}>{dark ? "☀ Light" : "☾ Dark"}</button>
    </div>
  </nav>;
  return <NextIntlClientProvider locale={locale} messages={locale === "vi" ? vi : en}><div data-home-preview>
    <nav className="home-preview-tools" aria-label="Preview controls">
      <Link href="/preview/house">House</Link>
      <button type="button" onClick={() => setLocale(locale === "vi" ? "en" : "vi")}>{locale === "vi" ? "English" : "Tiếng Việt"}</button>
      <button type="button" onClick={() => setTheme(dark ? "light" : "dark")}>{dark ? "Light" : "Dark"}</button>
    </nav>
    <StoryHomepage start="2025-02-09" today="2026-12-31" people={people} copy={{}}
      photos={{ cover: prints[0], polaroid1: prints[0], polaroid2: prints[1], polaroid3: prints[2], ending: prints[2] }}
      timeline={timeline} memoryDetails={details} liveDate={false} navbar={navbar} />
  </div></NextIntlClientProvider>;
}
