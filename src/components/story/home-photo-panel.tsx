"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { storyPhoto, type EditableHomeImage, type HomeImageValue } from "@/lib/story/fields";
import { editGroups } from "./home-edit-model";
import { homePhotoPreparation, portraitPreparation } from "./home-photo-preparation";
import { InlinePhotoPreparation, type PhotoCrop, type PhotoPreparation } from "./photo-preparation";
import { isSelectablePhoto, photoAccept } from "./photo-upload";
import styles from "./home-inline-editor.module.css";

export function PhotoChoice({ photo, caption = true }: {
  photo?: HomeImageValue | null;
  caption?: boolean;
}) {
  const t = useTranslations("story");
  return photo ? (
    <span className={styles.photoChoice}>
      <Image unoptimized src={storyPhoto(photo.id, "", 320).url} width={120} height={80} alt="" />
      {caption && photo.alt && <span>{photo.alt}</span>}
    </span>
  ) : <span>{t("noPhoto")}</span>;
}

export function CropInScene({ selector, preparation, ending = false, storyRoot, file, title, onCancel, onEncode, status }: {
  selector?: string;
  preparation: Extract<PhotoPreparation, object>;
  ending?: boolean;
  storyRoot: RefObject<HTMLDivElement | null>;
  file: File;
  title: string;
  onCancel: () => void;
  onEncode: (encode: () => Promise<File>) => Promise<boolean>;
  status?: React.ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const frame = useRef(0);
  const showCrop = useCallback(({ image, area }: PhotoCrop) => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const preview = canvas.current;
      const context = preview?.getContext("2d", { alpha: false });
      if (!preview || !context) return;
      context.fillStyle = "white";
      context.fillRect(0, 0, preview.width, preview.height);
      context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, preview.width, preview.height);
      preview.hidden = false;
    });
  }, []);

  useLayoutEffect(() => {
    const spot = selector ? storyRoot.current?.querySelector(selector) : null;
    const scene = spot?.querySelector(".cover-frame, .polaroid-image, .profile-portrait-media") ?? spot;
    if (!scene) return;
    const preview = document.createElement("canvas");
    preview.dataset.homePhotoPreview = "";
    preview.dataset.homePhotoCrop = "";
    preview.className = ending ? "ending-photo" : "";
    preview.setAttribute("aria-hidden", "true");
    preview.hidden = true;
    const ratio = preparation.aspectRatio;
    preview.width = 512;
    preview.height = Math.round(512 / ratio);
    scene.append(preview);
    canvas.current = preview;
    return () => {
      cancelAnimationFrame(frame.current);
      preview.remove();
      canvas.current = null;
    };
  }, [ending, preparation.aspectRatio, selector, storyRoot]);

  return <InlinePhotoPreparation file={file} preparation={preparation} title={title}
    onCancel={onCancel} onEncode={onEncode} onCrop={showCrop} status={status} />;
}

export function HomePhotoPanel({ slot, storyRoot, title, photo, preview, busy, issue, retry, onUpload, onRemove, onCaption }: {
  slot: EditableHomeImage | "portrait";
  storyRoot: RefObject<HTMLDivElement | null>;
  title: string;
  photo?: HomeImageValue | null;
  preview?: string;
  busy: boolean;
  issue?: React.ReactNode;
  retry?: () => void;
  onUpload: (encode: () => Promise<File>) => Promise<boolean>;
  onRemove: () => void;
  onCaption?: (caption: string, at: number) => void;
}) {
  const story = useTranslations("story");
  const t = useTranslations("homeEdit");
  const input = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [invalid, setInvalid] = useState(false);
  const finishCrop = () => {
    setFile(null);
    requestAnimationFrame(() => choose.current?.focus({ preventScroll: true }));
  };

  if (file) return (
    <CropInScene selector={slot === "portrait" ? editGroups.portrait.selectors[0] : editGroups[`photo_${slot}`].selectors[0]}
      preparation={slot === "portrait" ? portraitPreparation : homePhotoPreparation[slot]}
      ending={slot === "ending"} storyRoot={storyRoot} file={file} title={title}
      onCancel={finishCrop} onEncode={onUpload} status={<>
      {busy && <p role="status">{story("uploading")}</p>}
      {issue && <div role="alert">{issue}</div>}
    </>} />
  );

  return (
    <>
      {preview ? <Image className={styles.photoPreview} unoptimized src={preview} width={256} height={154} alt="" />
        : <PhotoChoice photo={photo} caption={false} />}
      <input ref={input} type="file" accept={photoAccept} className="sr-only" tabIndex={-1}
        onChange={(event) => {
          const selected = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!selected) return;
          const valid = isSelectablePhoto(selected);
          setInvalid(!valid);
          if (valid) setFile(selected);
        }} />
      <div className="flex flex-wrap gap-2">
        <Button ref={choose} type="button" variant="outline" data-choose-photo onClick={() => input.current?.click()}>
          {story(photo || busy ? "replacePhoto" : "selectPhoto")}
        </Button>
        <Button type="button" variant="ghost" disabled={!photo && !busy} onClick={onRemove}>{story("removePhoto")}</Button>
        {retry && <Button type="button" variant="outline" onClick={retry}>{story("retryUpload")}</Button>}
      </div>
      {slot !== "ending" && onCaption && <label className={styles.field}>
        <span>{t("caption")}</span>
        <textarea rows={2} maxLength={220} disabled={!photo} value={photo?.alt ?? ""}
          onChange={(event) => onCaption(event.currentTarget.value, event.timeStamp)} />
      </label>}
      {busy && <p role="status">{story("uploading")}</p>}
      {invalid && <p role="alert">{story("uploadFormat")}</p>}
      {issue && <div role="alert">{issue}</div>}
    </>
  );
}
