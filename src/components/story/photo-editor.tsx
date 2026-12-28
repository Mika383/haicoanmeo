"use client";

import {
  ArrowLeft,
  ArrowRight,
  FileImage,
  ImageOff,
  Upload,
} from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useContext, useId, useRef, useState } from "react";
import { z } from "zod";
import { LoadingInline } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StoryApiResponse } from "@/lib/story/api";
import { maxStoryImageBytes, type StoryPhoto } from "@/lib/story/fields";
import { StoryEditorContext } from "./editor";
import { preparePhotoJpeg } from "./photo-jpeg";
import {
  PhotoPreparationDialog,
  type PhotoPreparation,
} from "./photo-preparation";

const reservation = z.object({
  id: z.uuid(),
  endpoint: z.url(),
  fields: z.record(z.string(), z.string()),
});
const photoData = z.object({ id: z.uuid(), alt: z.string(), url: z.string() });

class UploadRequestError extends Error {
  constructor(readonly status: number) {
    super("Upload request failed");
  }
}

async function uploadRequest(body: object) {
  const response = await fetch("/api/v1/story/uploads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new UploadRequestError(response.status);
  const result: StoryApiResponse<unknown> = await response.json();
  return result.data;
}

type UploadIssue =
  | "uploadFailed"
  | "uploadFormat"
  | "uploadBrandFormat"
  | "uploadJpegFailed"
  | "uploadRateLimited"
  | "uploadPermission";

type PhotoReview = { preparation: PhotoPreparation; title: string };

function UploadPhoto({
  onPhoto,
  onBusyChange,
  replace = false,
  hasPhoto = replace,
  multiple = false,
  review,
}: {
  onPhoto: (photo: StoryPhoto) => void;
  onBusyChange?: (busy: boolean) => void;
  replace?: boolean;
  hasPhoto?: boolean;
  multiple?: boolean;
  review?: PhotoReview;
}) {
  const t = useTranslations("story");
  const { trackUpload } = useContext(StoryEditorContext);
  const input = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const status = useRef<HTMLDivElement>(null);
  const pendingReceipt = useRef<{ file: File; id: string } | null>(null);
  const running = useRef(false);
  const [phase, setPhase] = useState<
    "idle" | "preparing" | "sending" | "verifying" | "ready"
  >("idle");
  const [error, setError] = useState<UploadIssue | null>(null);
  const [retryFiles, setRetryFiles] = useState<File[]>([]);
  const [selected, setSelected] = useState<File | null>(null);
  const [progress, setProgress] = useState<{
    name: string;
    current: number;
    total: number;
  } | null>(null);
  const busy = phase === "preparing" || phase === "sending" || phase === "verifying";
  const selectLabel = review ? "selectPhoto" : multiple ? "uploadPhotos" : "upload";
  const original = review?.preparation === "original";
  const formatMessage = original ? "uploadBrandFormat" : "uploadFormat";

  function isSelectablePhoto(file: File) {
    return (
      /^image\/(jpeg|png|webp|avif)$/.test(file.type) &&
      file.size > 0 &&
      (!original || file.size <= maxStoryImageBytes)
    );
  }

  async function upload(files: File[]) {
    if (running.current || !files.length) return;
    setError(null);
    setRetryFiles([]);
    if (files.some((file) => !isSelectablePhoto(file))) {
      setPhase("idle");
      setError(formatMessage);
      return;
    }
    running.current = true;
    const finishUpload = trackUpload();
    onBusyChange?.(true);
    let completed = 0;
    try {
      for (const selectedFile of files) {
        setProgress({
          name: selectedFile.name,
          current: completed + 1,
          total: files.length,
        });
        let id =
          pendingReceipt.current?.file === selectedFile
            ? pendingReceipt.current.id
            : undefined;
        if (!id) {
          let file = selectedFile;
          if (!review) {
            setPhase("preparing");
            try {
              file = await preparePhotoJpeg(selectedFile);
            } catch {
              setPhase("idle");
              setRetryFiles(files.slice(completed));
              setError("uploadJpegFailed");
              return;
            }
          }
          setPhase("sending");
          const signed = reservation.parse(
            await uploadRequest({
              operation: "reserve",
              bytes: file.size,
              mime: file.type,
            }),
          );
          const data = new FormData();
          for (const [name, value] of Object.entries(signed.fields))
            data.append(name, value);
          data.append("file", file);
          const sent = await fetch(signed.endpoint, {
            method: "POST",
            body: data,
            signal: AbortSignal.timeout(90_000),
          });
          if (!sent.ok) throw new Error("Cloudinary upload failed");
          id = signed.id;
          pendingReceipt.current = { file: selectedFile, id };
        }
        setPhase("verifying");
        const photo = photoData.parse(
          await uploadRequest({ operation: "finalize", id }),
        );
        pendingReceipt.current = null;
        onPhoto(photo);
        completed += 1;
      }
      setPhase("ready");
    } catch (error) {
      setPhase("idle");
      if (error instanceof UploadRequestError) {
        if (error.status === 404 || error.status === 422)
          pendingReceipt.current = null;
        if (error.status === 403) {
          setError("uploadPermission");
          return;
        }
        if (error.status === 429) {
          setError("uploadRateLimited");
          setRetryFiles(files.slice(completed));
          return;
        }
      }
      setRetryFiles(files.slice(completed));
      setError("uploadFailed");
    } finally {
      running.current = false;
      onBusyChange?.(false);
      finishUpload();
    }
  }

  return (
    <div className="grid min-w-0 gap-2">
      <input
        ref={input}
        type="file"
        multiple={multiple && !review}
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (review && files[0]) {
            if (isSelectablePhoto(files[0])) {
              setSelected(files[0]);
            } else {
              setPhase("idle");
              setError(formatMessage);
            }
            return;
          }
          void upload(files);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          ref={chooseButton}
          type="button"
          variant="outline"
          className="h-auto min-h-11 gap-2 border-dashed px-3 py-2 whitespace-normal"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload aria-hidden="true" />
          {t(replace ? "replacePhoto" : selectLabel)}
        </Button>
        {retryFiles.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={busy}
            onClick={() => void upload(retryFiles)}
          >
            {t("retryUpload")}
          </Button>
        )}
      </div>
      <div
        ref={status}
        role="status"
        tabIndex={-1}
        className="text-sm text-muted-foreground empty:hidden"
      >
        {busy && progress && (
          <>
            <LoadingInline announce={false}>
              <span>
                {t(
                  phase === "preparing"
                    ? "cropPreparing"
                    : phase === "verifying"
                      ? "verifyingPhoto"
                      : "uploading",
                )}
                {multiple && (
                  <>
                    {" "}
                    {t("uploadPhotoProgress", {
                      current: progress.current,
                      total: progress.total,
                    })}
                  </>
                )}
              </span>
            </LoadingInline>
            <span className="block wrap-anywhere">{progress.name}</span>
          </>
        )}
        {phase === "ready" && hasPhoto && t("photoReady")}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {t(error, { name: progress?.name ?? "" })}
        </p>
      )}
      {review && selected && (
        <PhotoPreparationDialog
          file={selected}
          {...review}
          onCancel={() => setSelected(null)}
          onConfirm={(file) => {
            setSelected(null);
            void upload([file]);
          }}
          restoreFocus={() => {
            if (chooseButton.current?.disabled) status.current?.focus();
            else chooseButton.current?.focus();
          }}
        />
      )}
    </div>
  );
}

function PhotoPreview({ photo }: { photo: StoryPhoto }) {
  const t = useTranslations("story");
  const [failed, setFailed] = useState(false);
  return failed ? (
    <div className="grid aspect-[3/2] place-content-center justify-items-center gap-2 rounded-lg border border-dashed bg-muted p-3 text-center">
      <ImageOff className="size-5 text-muted-foreground" aria-hidden="true" />
      <p role="status" className="text-sm text-muted-foreground">
        {t("photoPreviewFailed")}
      </p>
      <Button
        type="button"
        variant="ghost"
        className="h-11"
        onClick={() => setFailed(false)}
      >
        {t("retryPreview")}
      </Button>
    </div>
  ) : (
    <Image
      src={photo.url}
      alt={photo.alt}
      width={320}
      height={214}
      loading="eager"
      unoptimized
      decoding="async"
      onError={() => setFailed(true)}
      className="aspect-[3/2] w-full rounded-lg bg-muted object-contain"
    />
  );
}

function RemovePhoto({
  onRemove,
  disabled,
}: {
  onRemove: () => void;
  disabled?: boolean;
}) {
  const t = useTranslations("story");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="min-h-11 text-destructive hover:text-destructive"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {t("removePhoto")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{t("removePhotoConfirm")}</DialogTitle>
          <DialogDescription className="sr-only">
            {t("removePhoto")}
          </DialogDescription>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t("cancel")}</Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                onRemove();
                setOpen(false);
              }}
            >
              {t("removePhoto")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function StoryPhotoPicker({
  initial,
  title,
  name,
  altName,
  preparation,
}: {
  initial?: StoryPhoto | null;
  title: string;
  name: string;
  altName?: string;
  preparation: PhotoPreparation;
}) {
  const t = useTranslations("story");
  const { markDirty } = useContext(StoryEditorContext);
  const [photo, setPhoto] = useState(initial ?? null);
  const [uploading, setUploading] = useState(false);
  const altId = useId();
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="grid min-w-0 content-start gap-3 rounded-xl border p-3"
    >
      <h3 id={titleId} className="text-sm font-semibold">
        {title}
      </h3>
      <input type="hidden" name={name} value={photo?.id ?? ""} />
      {photo ? (
        <PhotoPreview key={photo.url} photo={photo} />
      ) : (
        <div className="grid aspect-[3/2] place-content-center justify-items-center gap-2 rounded-lg border border-dashed bg-muted/50 p-3 text-center text-sm text-muted-foreground">
          <FileImage className="size-6 text-primary" aria-hidden="true" />
          <span>{t("noPhoto")}</span>
        </div>
      )}
      {altName && (
        <>
          <Label htmlFor={altId}>{t("photoAlt")}</Label>
          <Input
            id={altId}
            name={altName}
            maxLength={220}
            value={photo?.alt ?? ""}
            readOnly={!photo}
            className="h-11"
            onChange={(event) =>
              setPhoto(
                (previous) =>
                  previous && { ...previous, alt: event.target.value },
              )
            }
          />
        </>
      )}
      <div className="grid gap-1">
        <UploadPhoto
          replace={Boolean(photo)}
          review={{ title, preparation }}
          onBusyChange={setUploading}
          onPhoto={(next) => {
            setPhoto((previous) => ({ ...next, alt: previous?.alt ?? "" }));
            markDirty();
          }}
        />
        {photo && (
          <div>
            <RemovePhoto
              disabled={uploading}
              onRemove={() => {
                setPhoto(null);
                markDirty();
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}

export function PhotoCollectionEditor({
  initial,
  multiple = false,
  review,
}: {
  initial: StoryPhoto[];
} & (
  | { multiple: true; review?: never }
  | { multiple?: false; review?: PhotoReview }
)) {
  const t = useTranslations("story");
  const { markDirty } = useContext(StoryEditorContext);
  const [photos, setPhotos] = useState(initial);
  function move(index: number, step: number) {
    const next = [...photos];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setPhotos(next);
    markDirty();
  }
  return (
    <div className="grid gap-4">
      <input
        type="hidden"
        name="images"
        value={JSON.stringify(
          photos.map(({ id, alt }) => ({ assetId: id, alt })),
        )}
      />
      <div className="grid gap-4 min-[620px]:grid-cols-2 empty:hidden">
        {photos.map((photo, index) => (
          <div
            key={photo.id}
            className="grid min-w-0 gap-3 rounded-xl border p-3"
          >
            <PhotoPreview photo={photo} />
            {index === 0 && (
              <p className="w-fit rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
                {t("coverPhoto")}
              </p>
            )}
            <Input
              aria-label={t("photoAlt")}
              placeholder={t("photoAlt")}
              value={photo.alt}
              maxLength={220}
              className="h-11"
              onChange={(event) => {
                const alt = event.target.value;
                setPhotos((previous) =>
                  previous.map((item) =>
                    item.id === photo.id ? { ...item, alt } : item,
                  ),
                );
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-11"
                aria-label={t("previous")}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowLeft />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-11"
                aria-label={t("next")}
                disabled={index === photos.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowRight />
              </Button>
              <RemovePhoto
                onRemove={() => {
                  setPhotos((previous) =>
                    previous.filter((item) => item.id !== photo.id),
                  );
                  markDirty();
                }}
              />
            </div>
          </div>
        ))}
      </div>
      <UploadPhoto
        multiple={multiple}
        review={review}
        hasPhoto={photos.length > 0}
        onPhoto={(photo) => {
          setPhotos((previous) => [...previous, photo]);
          markDirty();
        }}
      />
      <p className="text-sm text-muted-foreground">{t("uploadFormat")}</p>
    </div>
  );
}
