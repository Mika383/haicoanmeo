import { ArrowRight, BookOpen, Plus } from "lucide-react";
import Image from "next/image";
import Link from "@/components/route-link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { StoryManageShell } from "@/components/story/manage-shell";
import { Button } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth/server";
import { findMemories, storyPhoto } from "@/lib/story/data";

export default async function MemoriesEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  await requireOwner();
  const { cursor } = await searchParams;
  const [t, locale, page] = await Promise.all([
    getTranslations("story"),
    getLocale(),
    findMemories(cursor, true),
  ]);
  if (cursor && !page.rows.length) redirect("/manage/memories");
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const addMemory = (
    <Button asChild className="h-11 gap-2 px-4">
      <Link href="/manage/memories/new">
        <Plus aria-hidden="true" />
        {t("newMemory")}
      </Link>
    </Button>
  );
  return (
    <StoryManageShell
      section="memories"
      title={t("memories")}
      description={t("manageMemoriesDescription")}
      actions={page.rows.length ? addMemory : undefined}
    >
      {page.rows.length ? (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {page.rows.map((row) => {
            const cover = row.images[0];
            const visibilityClass = row.publishedAt
              ? "bg-secondary font-medium text-primary"
              : "bg-muted";
            return (
              <li key={row.id}>
                <Link
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3 hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:gap-4 sm:p-4"
                  href={`/manage/memories/${row.id}`}
                >
                  {cover ? (
                    <Image
                      src={storyPhoto(cover.assetId, "", 320).url}
                      alt=""
                      width={96}
                      height={72}
                      loading="lazy"
                      unoptimized
                      className="aspect-[4/3] w-14 rounded-md bg-muted object-cover sm:w-24"
                    />
                  ) : (
                    <span
                      className="grid aspect-[4/3] w-14 place-items-center rounded-md bg-secondary text-primary sm:w-24"
                      aria-hidden="true"
                    >
                      <BookOpen className="size-5" />
                    </span>
                  )}
                  <div className="min-w-0 space-y-1">
                    <p className="line-clamp-2 font-medium wrap-anywhere">
                      {row.title}
                    </p>
                    {row.summary && (
                      <p className="line-clamp-1 text-sm text-muted-foreground wrap-anywhere">
                        {row.summary}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <time
                        dateTime={row.occurredOn.toISOString().slice(0, 10)}
                      >
                        {date.format(row.occurredOn)}
                      </time>
                      <span
                        className={`rounded-full px-2 py-1 ${visibilityClass}`}
                      >
                        {t(row.publishedAt ? "public" : "draft")}
                      </span>
                    </div>
                  </div>
                  <ArrowRight
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <section className="grid justify-items-center gap-4 rounded-2xl border bg-card px-5 py-14 text-center">
          <span
            className="grid size-14 place-items-center rounded-2xl bg-secondary text-primary"
            aria-hidden="true"
          >
            <BookOpen className="size-6" />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold">{t("emptyMemoriesTitle")}</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              {t("emptyMemoriesDescription")}
            </p>
          </div>
          {addMemory}
        </section>
      )}
      {page.nextCursor && (
        <div className="flex justify-end">
          <Button asChild variant="outline" className="h-11 px-4">
            <Link
              href={`/manage/memories?cursor=${encodeURIComponent(page.nextCursor)}`}
            >
              {t("nextMemoryPage")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      )}
    </StoryManageShell>
  );
}
