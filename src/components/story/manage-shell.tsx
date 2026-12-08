import {
  ArrowUpRight,
  BookOpen,
  House,
  Images,
  ShieldCheck,
  UserRound,
  UsersRound,
} from "lucide-react";
import Link from "@/components/route-link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

const sections = [
  { key: "home", href: "/manage/home", icon: House },
  { key: "gallery", href: "/manage/gallery", icon: Images },
  { key: "memories", href: "/manage/memories", icon: BookOpen },
  { key: "profile", href: "/manage/profile/story", icon: UsersRound },
  { key: "account", href: "/manage/profile", icon: UserRound },
  { key: "security", href: "/manage/security", icon: ShieldCheck },
] as const;

export async function StoryManageShell({
  section,
  title,
  description,
  actions,
  children,
}: {
  section: (typeof sections)[number]["key"];
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const t = await getTranslations("story");
  return (
    <main className="mx-auto grid w-full max-w-[1260px] gap-7 px-4 py-8 sm:px-8 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-10 lg:py-12">
      <nav
        className="self-start rounded-2xl border bg-card p-2 text-sm lg:sticky lg:top-24"
        aria-label={t("manage")}
      >
        <ul className="flex flex-wrap gap-1 lg:grid">
          {sections.map(({ key, href, icon: Icon }) => (
            <li key={key}>
              <Button
                asChild
                variant={key === section ? "secondary" : "ghost"}
                className="h-auto min-h-11 justify-start gap-2.5 whitespace-normal px-3 py-2 text-start lg:w-full"
              >
                <Link
                  href={href}
                  aria-current={key === section ? "location" : undefined}
                >
                  <Icon aria-hidden="true" />
                  {t(key === "home" ? "editHomepage" : key)}
                </Link>
              </Button>
            </li>
          ))}
          <li className="lg:mt-1 lg:border-t lg:pt-1">
            <Button
              asChild
              variant="ghost"
              className="h-11 justify-start gap-2.5 px-3 lg:w-full"
            >
              <Link href="/">
                <ArrowUpRight aria-hidden="true" />
                {t("openSite")}
              </Link>
            </Button>
          </li>
        </ul>
      </nav>
      <div className="grid min-w-0 content-start gap-6">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b pb-5">
          <div className="min-w-0 space-y-2">
            <h1 className="font-[Literata,Georgia,serif] text-3xl leading-tight font-medium tracking-tight sm:text-4xl">
              {title}
            </h1>
            {description && (
              <p className="max-w-[65ch] text-sm text-muted-foreground wrap-anywhere">
                {description}
              </p>
            )}
          </div>
          {actions}
        </header>
        {children}
      </div>
    </main>
  );
}

export function StoryManageSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section
      className="grid min-w-0 gap-5 rounded-2xl border bg-card p-4 text-card-foreground sm:p-6"
      aria-label={title}
    >
      <header className="space-y-1.5">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && (
          <p className="max-w-[65ch] text-sm text-muted-foreground wrap-anywhere">
            {description}
          </p>
        )}
      </header>
      {children}
    </section>
  );
}
