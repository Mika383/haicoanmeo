import { Plus } from "lucide-react";
import Link from "@/components/route-link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  AlbumGrid,
  GalleryEmpty,
  GalleryPagination,
} from "@/components/gallery/gallery";
import { StoryManageShell } from "@/components/story/manage-shell";
import { Button } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth/server";
import { listAlbums } from "@/lib/gallery/data";

export default async function ManageGalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  await requireOwner();
  const { cursor } = await searchParams;
  const [t, gallery] = await Promise.all([
    getTranslations("story"),
    listAlbums(cursor, true),
  ]);
  if (cursor && !gallery.albums.length) redirect("/manage/gallery");

  const addAlbum = (
    <Button asChild className="h-11 px-4">
      <Link href="/manage/gallery/new">
        <Plus aria-hidden="true" />
        {t("newAlbum")}
      </Link>
    </Button>
  );
  return (
    <StoryManageShell
      section="gallery"
      title={t("manageAlbums")}
      actions={gallery.albums.length ? addAlbum : undefined}
    >
      {gallery.albums.length ? (
        <AlbumGrid albums={gallery.albums} manage />
      ) : (
        <GalleryEmpty text={t("emptyManagedGallery")}>{addAlbum}</GalleryEmpty>
      )}
      <GalleryPagination
        path="/manage/gallery"
        cursor={cursor}
        next={gallery.nextCursor}
      />
    </StoryManageShell>
  );
}
