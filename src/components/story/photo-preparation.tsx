"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { preparePhotoJpeg } from "./photo-jpeg";

export type PhotoPreparation =
  | "original"
  | "sourceRatio"
  | { aspectRatio: number; arch?: boolean; responsive?: boolean };

type Position = { x: number; y: number };

const center = { x: 0, y: 0 };
const maxOutputEdge = 1600;
const arrowOffsets = new Map<string, Position>([
  ["ArrowLeft", { x: 0.08, y: 0 }],
  ["ArrowRight", { x: -0.08, y: 0 }],
  ["ArrowUp", { x: 0, y: 0.08 }],
  ["ArrowDown", { x: 0, y: -0.08 }],
]);

function clampPosition(value: number) {
  return Math.max(-1, Math.min(1, value));
}

function cropArea(
  image: HTMLImageElement,
  aspectRatio: number,
  zoom: number,
  position: Position,
) {
  const width =
    Math.min(image.naturalWidth, image.naturalHeight * aspectRatio) / zoom;
  const height = width / aspectRatio;
  return {
    width,
    height,
    x: (Math.max(0, image.naturalWidth - width) * (1 + position.x)) / 2,
    y: (Math.max(0, image.naturalHeight - height) * (1 + position.y)) / 2,
  };
}

export type PhotoCrop = { image: HTMLImageElement; area: ReturnType<typeof cropArea> };

type PreparationProps = {
  file: File;
  preparation: PhotoPreparation;
  title: string;
  onCancel: () => void;
  onConfirm: (file: File) => void;
};

export function PhotoPreparationDialog(props: PreparationProps & { restoreFocus: () => void }) {
  return <PhotoPreparationView {...props} />;
}

export function InlinePhotoPreparation(props: Omit<PreparationProps, "onConfirm"> & {
  onCrop: (crop: PhotoCrop) => void;
  onEncode: (encode: () => Promise<File>) => Promise<boolean>;
  status?: ReactNode;
}) {
  return <PhotoPreparationView {...props} inline />;
}

function PhotoPreparationView({
  file, preparation, title, onCancel, onConfirm, restoreFocus, inline, onCrop, onEncode, status,
}: Omit<PreparationProps, "onConfirm"> & {
  onConfirm?: PreparationProps["onConfirm"];
  restoreFocus?: () => void;
  inline?: boolean;
  onCrop?: (crop: PhotoCrop) => void;
  onEncode?: (encode: () => Promise<File>) => Promise<boolean>;
  status?: ReactNode;
}) {
  const t = useTranslations("story");
  const editor = useTranslations("homeEdit");
  const zoomId = useId();
  const cropFrame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const encoding = useRef(false);
  const mounted = useRef(false);
  const [source, setSource] = useState<{ image: HTMLImageElement; url: string }>();
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState<Position>(center);
  const [preparing, setPreparing] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [error, setError] = useState<"cropDecodeFailed" | "cropExportFailed">();
  const modified = zoom !== 1 || position.x !== 0 || position.y !== 0;
  const original = preparation === "original";
  const aspectRatio =
    typeof preparation === "object"
      ? preparation.aspectRatio
      : source
        ? source.image.naturalWidth / source.image.naturalHeight
        : 1;
  const crop =
    source && !original
      ? cropArea(source.image, aspectRatio, zoom, position)
      : null;
  const canPanX = Boolean(
    source && crop && source.image.naturalWidth - crop.width > 0.5,
  );
  const canPanY = Boolean(
    source && crop && source.image.naturalHeight - crop.height > 0.5,
  );

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => setSource({ image, url });
    image.onerror = () => setError("cropDecodeFailed");
    image.src = url;
    return () => {
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    if (!modified) return;
    const protectCrop = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", protectCrop);
    return () => window.removeEventListener("beforeunload", protectCrop);
  }, [modified]);

  useLayoutEffect(() => {
    if (source && crop) onCrop?.({ image: source.image, area: crop });
  }, [crop, onCrop, source]);

  useLayoutEffect(() => {
    if (inline && source) cropFrame.current?.focus({ preventScroll: true });
  }, [inline, source]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function close() {
    if (encoding.current) return;
    if (discard) setDiscard(false);
    else if (modified && !inline) setDiscard(true);
    else onCancel();
  }

  async function confirm() {
    if (!source || encoding.current) return;
    if (!crop) {
      onConfirm?.(file);
      return;
    }
    encoding.current = true;
    setPreparing(true);
    setError(undefined);
    try {
      const encode = () => preparePhotoJpeg(file, {
        image: source.image,
        area: crop,
        maxEdge: maxOutputEdge,
      });
      if (onEncode) {
        const started = await onEncode(encode);
        if (mounted.current) {
          if (started) onCancel();
          else setPreparing(false);
        }
      } else {
        const prepared = await encode();
        if (mounted.current) onConfirm?.(prepared);
      }
    } catch {
      setError("cropExportFailed");
      setPreparing(false);
    } finally {
      encoding.current = false;
    }
  }

  function shift(x: number, y: number) {
    setPosition((previous) => ({
      x: clampPosition(previous.x + x),
      y: clampPosition(previous.y + y),
    }));
  }

  const controls = (
    <>
      {source && crop && (
        <div
          ref={cropFrame}
          role="group"
          aria-label={t("cropFrame")}
          tabIndex={0}
          className="relative mx-auto touch-none select-none overflow-hidden rounded-lg bg-white outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring data-[draggable=true]:cursor-grab data-[draggable=true]:active:cursor-grabbing"
          data-draggable={canPanX || canPanY}
          style={{
            aspectRatio,
              width: inline
                ? `min(100%, calc(var(--home-crop-frame-height, 32dvh) * ${aspectRatio}))`
                : `min(100%, ${aspectRatio * 40}dvh)`,
            borderRadius:
              typeof preparation === "object" && preparation.arch
                ? "52% 52% 5px 5px / 36% 36% 5px 5px"
                : undefined,
          }}
          onPointerDown={(event) => {
            if (
              preparing ||
              discard ||
              drag.current ||
              event.button !== 0 ||
              (!canPanX && !canPanY)
            ) {
              return;
            }
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = {
              id: event.pointerId,
              x: event.clientX,
              y: event.clientY,
            };
          }}
          onPointerMove={(event) => {
            const previous = drag.current;
            if (!previous || previous.id !== event.pointerId || preparing || discard) {
              return;
            }
            const frame = event.currentTarget.getBoundingClientRect();
            const xRange =
              ((source.image.naturalWidth / crop.width - 1) * frame.width) / 2;
            const yRange =
              ((source.image.naturalHeight / crop.height - 1) * frame.height) / 2;
            shift(
              xRange > 0.5 ? (previous.x - event.clientX) / xRange : 0,
              yRange > 0.5 ? (previous.y - event.clientY) / yRange : 0,
            );
            drag.current = { ...previous, x: event.clientX, y: event.clientY };
          }}
          onLostPointerCapture={(event) => {
            if (drag.current?.id === event.pointerId) drag.current = null;
          }}
          onKeyDown={(event) => {
            if (preparing || discard) return;
            const step = arrowOffsets.get(event.key);
            if (!step) return;
            event.preventDefault();
            shift(canPanX ? step.x : 0, canPanY ? step.y : 0);
          }}
        >
          <Image
            src={source.url}
            alt=""
            width={source.image.naturalWidth}
            height={source.image.naturalHeight}
            unoptimized
            loading="eager"
            draggable={false}
            className="pointer-events-none absolute max-w-none"
            style={{
              width: `${source.image.naturalWidth / crop.width * 100}%`,
              height: `${source.image.naturalHeight / crop.height * 100}%`,
              left: `${-crop.x / crop.width * 100}%`,
              top: `${-crop.y / crop.height * 100}%`,
            }}
          />
        </div>
      )}
      {source && original && (
        <div className="grid min-h-32 place-items-center rounded-lg border bg-muted p-4">
          <Image
            src={source.url}
            alt={t("cropFrame")}
            width={source.image.naturalWidth}
            height={source.image.naturalHeight}
            className="h-auto max-h-[40dvh] w-auto max-w-full object-contain"
            unoptimized
            loading="eager"
          />
        </div>
      )}
      {!source && !error && <p role="status">{t("cropLoading")}</p>}
      {source && crop && (
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <div className="grid gap-1">
            <Label htmlFor={zoomId}>{t("cropZoom")}</Label>
            <input
              id={zoomId}
              type="range"
              min={1}
              max={4}
              step={0.01}
              value={zoom}
              disabled={preparing || discard}
              aria-valuetext={`${Math.round(zoom * 100)}%`}
              className="h-8 w-full accent-primary"
              onChange={(event) => {
                const next = event.currentTarget.valueAsNumber;
                setZoom(next);
                if (next === 1) {
                  const baseCrop = cropArea(source.image, aspectRatio, 1, center);
                  setPosition((current) => ({
                    x: source.image.naturalWidth - baseCrop.width > 0.5 ? current.x : 0,
                    y: source.image.naturalHeight - baseCrop.height > 0.5 ? current.y : 0,
                  }));
                }
              }}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            disabled={!modified || preparing || discard}
            onClick={() => {
              setZoom(1);
              setPosition(center);
            }}
          >
            {t("cropReset")}
          </Button>
        </div>
      )}
      {typeof preparation === "object" && preparation.responsive && (
        <p className="text-xs text-muted-foreground" data-crop-hint>{t("cropResponsiveHint")}</p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {t(error)}
        </p>
      )}
      {discard && <p role="alert">{t("cropDiscardPrompt")}</p>}
    </>
  );
  const actions = (
    <>
      {discard ? (
        <>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => setDiscard(false)}
          >
            {t("cropKeepEditing")}
          </Button>
          <Button type="button" variant="destructive" className="min-h-11" onClick={onCancel}>
            {t("cropDiscard")}
          </Button>
        </>
      ) : (
        <>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={preparing}
            onClick={close}
          >
            {t("cancel")}
          </Button>
          <Button
            type="button"
            className="min-h-11"
            disabled={!source || preparing}
            onClick={() => void confirm()}
          >
            {preparing ? t("cropPreparing") : inline ? editor("usePhoto") : t("cropConfirmUpload")}
          </Button>
        </>
      )}
    </>
  );
  if (inline) return (
    <div className="grid gap-2" data-inline-photo-crop data-lenis-prevent aria-label={title}>
      <div className="grid gap-2" data-crop-controls>{controls}{status}</div>
      <div className="flex flex-wrap justify-end gap-2" data-crop-actions>{actions}</div>
    </div>
  );
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:max-w-xl"
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus?.();
        }}
        onInteractOutside={(event) => event.preventDefault()}
        onChange={(event) => event.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle>
            {t(original ? "previewPhotoTitle" : "cropPhotoTitle", { title })}
          </DialogTitle>
          <DialogDescription>
            {t(original ? "previewOriginalHint" : "cropHint")}
          </DialogDescription>
        </DialogHeader>
        {controls}
        <DialogFooter>{actions}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
