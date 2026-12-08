import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageMenu } from "@/components/language-menu";
import { ThemeMenu } from "@/components/theme-menu";

export async function SiteHeader() {
  const site = await getTranslations("site");
  return (
    <header className="sticky top-3 z-10 mx-auto max-w-4xl px-5 pt-4 sm:px-8">
      <div className="glass-surface flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl px-2 py-1.5">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Image
            src="/brand/logo-icon.webp"
            alt=""
            width={32}
            height={27}
            className="h-auto w-8 shrink-0"
          />
          {site("title")}
        </Link>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1 sm:gap-2">
          <LanguageMenu />
          <ThemeMenu />
        </div>
      </div>
    </header>
  );
}
