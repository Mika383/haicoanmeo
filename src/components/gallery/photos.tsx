"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

type Photo = {
  id: string;
  url: string;
  fullUrl: string;
  alt: string;
  position: number;
};

export function GalleryPhotos({
  photos,
  title,
}: {
  photos: Photo[];
  title: string;
}) {
  const t = useTranslations("story");
  const [selected, setSelected] = useState<number | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = selected === null ? null : photos[selected];

  function move(step: number) {
    setSelected((previous) =>
      previous === null
        ? null
        : Math.max(0, Math.min(photos.length - 1, previous + step)),
    );
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={t("openGalleryPhoto", { number: photo.position + 1 })}
              className="block w-full cursor-zoom-in overflow-hidden rounded-xl border bg-secondary focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring"
              onClick={(event) => {
                trigger.current = event.currentTarget;
                setSelected(index);
              }}
            >
              <Image
                src={photo.url}
                alt={photo.alt}
                width={480}
                height={360}
                unoptimized
                className="aspect-[4/3] w-full object-cover"
              />
            </button>
          </li>
        ))}
      </ul>
      <Dialog
        open={current != null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent
          className="gap-3 sm:max-w-4xl"
          onCloseAutoFocus={(event) => {
            if (!trigger.current) return;
            event.preventDefault();
            trigger.current.focus();
          }}
          onKeyDown={(event) => {
            if (
              event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey
            )
              return;
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              move(event.key === "ArrowLeft" ? -1 : 1);
            }
          }}
        >
          {current && (
            <>
              <DialogTitle className="pe-8" aria-live="polite">
                {t("galleryPhotoNumber", { number: current.position + 1 })}
              </DialogTitle>
              <DialogDescription className="sr-only">{title}</DialogDescription>
              <Image
                key={current.id}
                src={current.fullUrl}
                alt={current.alt}
                width={1200}
                height={800}
                unoptimized
                loading="eager"
                className="h-auto max-h-[65dvh] w-full rounded-lg bg-muted object-contain"
              />
              {current.alt && (
                <p className="text-sm text-muted-foreground wrap-anywhere">
                  {current.alt}
                </p>
              )}
              {photos.length > 1 && (
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-11"
                    disabled={selected === 0}
                    aria-label={t("previous")}
                    onClick={() => move(-1)}
                  >
                    <ArrowLeft aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-11"
                    disabled={selected === photos.length - 1}
                    aria-label={t("next")}
                    onClick={() => move(1)}
                  >
                    <ArrowRight aria-hidden="true" />
                  </Button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
