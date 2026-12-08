import { ArrowLeft, ArrowRight, Images } from "lucide-react";
import Image from "next/image";
import Link from "@/components/route-link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { listAlbums } from "@/lib/gallery/data";

type Albums = Awaited<ReturnType<typeof listAlbums>>["albums"];

export function GalleryShell({
  title,
  before,
  detail,
  actions,
  children,
}: {
  title: string;
  before?: ReactNode;
  detail?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto grid w-full max-w-[1260px] content-start gap-7 px-4 pt-8 pb-16 sm:px-8 sm:pt-14">
      {before}
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b pb-5">
        <div className="min-w-0 space-y-2">
          <h1 className="font-[Literata,Georgia,serif] text-4xl leading-tight font-medium tracking-tight wrap-anywhere sm:text-5xl">
            {title}
          </h1>
          {detail}
        </div>
        {actions}
      </header>
      {children}
    </main>
  );
}

export function GalleryEmpty({
  text,
  children,
}: {
  text: string;
  children?: ReactNode;
}) {
  return (
    <section className="grid justify-items-center gap-3 rounded-2xl border bg-card p-6 py-14 text-center">
      <span
        className="grid size-14 place-items-center rounded-2xl bg-secondary text-primary"
        aria-hidden="true"
      >
        <Images className="size-6" />
      </span>
      <p className="text-sm text-muted-foreground">{text}</p>
      {children}
    </section>
  );
}

export async function AlbumGrid({
  albums,
  manage = false,
}: {
  albums: Albums;
  manage?: boolean;
}) {
  const t = await getTranslations("story");
  return (
    <ul
      className={`grid grid-cols-2 gap-3 sm:gap-5 ${manage ? "xl:grid-cols-3" : "lg:grid-cols-3"}`}
    >
      {albums.map((album) => (
        <li key={album.id} className="min-w-0">
          <Link
            href={
              manage ? `/manage/gallery/${album.id}` : `/gallery/${album.id}`
            }
            className="group block h-full overflow-hidden rounded-xl border bg-card text-card-foreground focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring sm:rounded-2xl"
          >
            {album.cover ? (
              <Image
                src={album.cover}
                alt=""
                width={480}
                height={360}
                unoptimized
                className="aspect-[4/3] w-full bg-secondary object-cover"
              />
            ) : (
              <span
                className="grid aspect-[4/3] w-full place-items-center bg-secondary text-primary"
                aria-hidden="true"
              >
                <Images className="size-7 sm:size-9" />
              </span>
            )}
            <div className="grid gap-1.5 p-3 sm:p-4">
              <h2 className="font-semibold wrap-anywhere group-hover:underline group-hover:underline-offset-4">
                {album.title}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:text-sm">
                <span>{t("photoCount", { count: album.photoCount })}</span>
                {manage && (
                  <span className="rounded-full bg-secondary px-2 py-1 font-medium text-secondary-foreground">
                    {t(album.isPublic ? "public" : "privateAlbum")}
                  </span>
                )}
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export async function GalleryPagination({
  path,
  cursor,
  next,
}: {
  path: string;
  cursor?: string;
  next: string | null;
}) {
  if (!cursor && next === null) return null;
  const t = await getTranslations("story");
  return (
    <div className="flex flex-wrap justify-between gap-3">
      {cursor && (
        <Button asChild variant="outline" className="h-11 px-4">
          <Link href={path}>
            <ArrowLeft aria-hidden="true" />
            {t("galleryFirstPage")}
          </Link>
        </Button>
      )}
      {next !== null && (
        <Button asChild variant="outline" className="ms-auto h-11 px-4">
          <Link href={`${path}?cursor=${encodeURIComponent(next)}`}>
            {t("galleryNextPage")}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      )}
    </div>
  );
}
