import { ArrowLeft } from "lucide-react";
import Link from "@/components/route-link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import {
  GalleryEmpty,
  GalleryPagination,
  GalleryShell,
} from "@/components/gallery/gallery";
import { GalleryPhotos } from "@/components/gallery/photos";
import { Button } from "@/components/ui/button";
import { canManageGallery, readAlbum } from "@/lib/gallery/data";

export default async function GalleryAlbumPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cursor?: string }>;
}) {
  const [{ id }, { cursor }, admin] = await Promise.all([
    params,
    searchParams,
    canManageGallery(),
  ]);
  if (!z.uuid().safeParse(id).success) notFound();
  const album = await readAlbum(id, cursor, admin);
  if (!album) notFound();

  const path = `/gallery/${id}`;
  if (cursor && !album.photos.length) redirect(path);
  const t = await getTranslations("story");
  return (
    <GalleryShell
      title={album.title}
      before={
        <Link
          href="/gallery"
          className="inline-flex min-h-11 w-fit items-center gap-2 text-sm text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("gallery")}
        </Link>
      }
      detail={
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{t("photoCount", { count: album.photoCount })}</span>
          {!album.isPublic && (
            <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
              {t("privateAlbum")}
            </span>
          )}
        </div>
      }
      actions={
        admin && (
          <Button asChild variant="outline" className="h-11 px-4">
            <Link href={`/manage/gallery/${id}`}>{t("editAlbum")}</Link>
          </Button>
        )
      }
    >
      {album.photos.length ? (
        <GalleryPhotos photos={album.photos} title={album.title} />
      ) : (
        <GalleryEmpty text={t("emptyAlbum")} />
      )}
      <GalleryPagination path={path} cursor={cursor} next={album.nextCursor} />
    </GalleryShell>
  );
}
