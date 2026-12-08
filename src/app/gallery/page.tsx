import { Settings2 } from "lucide-react";
import Link from "@/components/route-link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  AlbumGrid,
  GalleryEmpty,
  GalleryPagination,
  GalleryShell,
} from "@/components/gallery/gallery";
import { Button } from "@/components/ui/button";
import { canManageGallery, listAlbums } from "@/lib/gallery/data";

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const { cursor } = await searchParams;
  const [t, gallery, admin] = await Promise.all([
    getTranslations("story"),
    listAlbums(cursor),
    canManageGallery(),
  ]);
  if (cursor && !gallery.albums.length) redirect("/gallery");

  return (
    <GalleryShell
      title={t("gallery")}
      actions={
        admin && (
          <Button asChild variant="outline" className="h-11 px-4">
            <Link href="/manage/gallery">
              <Settings2 aria-hidden="true" />
              {t("manageAlbums")}
            </Link>
          </Button>
        )
      }
    >
      {gallery.albums.length ? (
        <AlbumGrid albums={gallery.albums} />
      ) : (
        <GalleryEmpty text={t("emptyPublicGallery")} />
      )}
      <GalleryPagination
        path="/gallery"
        cursor={cursor}
        next={gallery.nextCursor}
      />
    </GalleryShell>
  );
}
