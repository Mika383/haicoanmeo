"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { storyPhoto } from "@/lib/story/fields";
import { storyDate } from "@/lib/story/form-values";
import type { MemoryField } from "@/lib/story/memory-values";
import { memoryCardSelector, type useHomeMemories } from "./home-memories";
import { memoryPhotoPreparation } from "./home-photo-preparation";
import { CropInScene, PhotoChoice } from "./home-photo-panel";
import { isSelectablePhoto, photoAccept } from "./photo-upload";
import styles from "./home-inline-editor.module.css";

type Editor = ReturnType<typeof useHomeMemories>;

export function MemoryUploadNotices({ editor, nextSerial }: { editor: Editor; nextSerial: () => number }) {
  const t = useTranslations("homeEdit");
  const story = useTranslations("story");
  return Object.entries(editor.uploads.jobs).map(([key, job]) => {
    const [id] = key.split("/");
    if (!job?.issue || id === editor.selected) return null;
    const title = editor.changes[id]?.draft?.title || editor.titleFor(id) || t("unnamedMemory");
    const file = job.file;
    return <div key={key} className={styles.notice} role="alert">
      {title} · {job.issue === "expired" ? <>{t("uploadExpired")} <a href="/login" target="_blank" rel="noopener noreferrer">{t("login")}</a></> : story(job.issue)}
      {file && <Button type="button" variant="ghost"
        onClick={() => editor.uploads.start(key as `${string}/${string}`, nextSerial(), file, job.receipt)}>{story("retryUpload")}</Button>}
    </div>;
  });
}

export function HomeMemoryPanel({ editor, root, nextSerial, onArchive }: {
  editor: Editor; root: RefObject<HTMLDivElement | null>; nextSerial: () => number; onArchive: () => void;
}) {
  const t = useTranslations("homeEdit");
  const story = useTranslations("story");
  const item = editor.item;
  const [date, setDate] = useState<string>();
  const [crop, setCrop] = useState<{ file: File; key: `${string}/${string}`; cover: boolean }>();
  const [formatError, setFormatError] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const replacement = useRef<string | null>(null);
  if (!item) return null;
  const id = item.id;
  const issue = editor.issues.find((entry) => entry.id === id);
  const jobs = Object.entries(editor.uploads.jobs).flatMap(([key, job]) =>
    job && key.startsWith(`${id}/`) ? [[key as `${string}/${string}`, job] as const] : [],
  );
  const change = (field: "title" | "summary" | "body" | "location", value: string, at: number) =>
    editor.change(id, { [field]: value }, field, at);
  const choose = (assetId: string | null) => {
    replacement.current = assetId;
    input.current?.click();
  };
  const pickCover = (assetId: string) => {
    const photo = item.images.find((image) => image.assetId === assetId);
    if (photo) editor.change(id, { images: [photo, ...item.images.filter((image) => image !== photo)] });
  };
  if (crop) return <CropInScene
    selector={crop.cover ? `${memoryCardSelector(id)} [data-memory-image]` : undefined}
    preparation={memoryPhotoPreparation} storyRoot={root} file={crop.file} title={item.title || t("unnamedMemory")}
    onCancel={() => setCrop(undefined)}
    onEncode={(encode) => editor.uploads.prepare(crop.key, nextSerial(), encode)}
    status={jobs.some(([, job]) => !job.image && !job.issue) && <p role="status">{story("uploading")}</p>}
  />;

  return (
    <div className={styles.memoryFields} data-lenis-prevent>
      <label className={styles.field}>{t("memoryName")}
        <input data-memory-name required maxLength={150} value={item.title}
          aria-invalid={issue?.reason === "title"}
          onChange={(event) => change("title", event.currentTarget.value, event.timeStamp)} />
      </label>
      {issue?.reason === "title" && <p role="alert">{t("memoryTitleRequired")}</p>}
      <label className={styles.field}>{story("date")}
        <input type="date" required min="0100-01-01" value={date ?? item.date} aria-invalid={date !== undefined}
          onBlur={() => setDate(undefined)}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (storyDate.safeParse(value).success) {
              setDate(undefined);
              editor.change(id, { date: value });
            } else setDate(value);
          }} />
      </label>
      <label><input type="checkbox" checked={item.visibility === "public"}
        onChange={(event) => editor.change(id, { visibility: event.currentTarget.checked ? "public" : "draft" })} />
        {" "}{t("memoryVisible")}
      </label>
      <div className={styles.memoryFields}>
        <input ref={input} type="file" accept={photoAccept} className="sr-only" tabIndex={-1}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            if (!isSelectablePhoto(file)) { setFormatError(true); return; }
            setFormatError(false);
            const target = replacement.current;
            setCrop({
              file, key: `${id}/${target ?? `+${crypto.randomUUID()}`}`,
              cover: target ? item.images[0]?.assetId === target : item.images.length === 0,
            });
          }} />
        <Button type="button" variant="outline" onClick={() => choose(null)}>{story("selectPhoto")}</Button>
        {formatError && <p role="alert">{story("uploadFormat")}</p>}
        <ol className={styles.memoryPhotos}>
          {item.images.map(({ assetId, alt }, index) => (
            <li key={assetId}>
              <Image unoptimized src={storyPhoto(assetId, "", 320).url} alt="" width={82} height={58} />
              <div className={styles.memoryFields}>
                <label className={styles.field}>{story("photoAlt")}
                  <input maxLength={220} value={alt} onChange={(event) => editor.change(id, {
                    images: item.images.map((image) => image.assetId === assetId ? { ...image, alt: event.currentTarget.value } : image),
                  }, `images:${assetId}`, event.timeStamp)} />
                </label>
                <div className="flex flex-wrap gap-1">
                  {index === 0 ? <span>{story("coverPhoto")}</span> :
                    <Button type="button" variant="ghost" onClick={() => pickCover(assetId)}>{t("makeMemoryCover")}</Button>}
                  <Button type="button" variant="outline" onClick={() => choose(assetId)}>{story("replacePhoto")}</Button>
                  <Button type="button" variant="ghost" onClick={() => {
                    editor.uploads.forget(`${id}/${assetId}`);
                    editor.change(id, { images: item.images.filter((image) => image.assetId !== assetId) });
                  }}>{story("removePhoto")}</Button>
                </div>
                {issue?.assetId === assetId && <p role="alert">{t("memoryPhotoUnavailable")}</p>}
              </div>
            </li>
          ))}
        </ol>
        {jobs.map(([key, job]) => job.issue ? (
          <p key={key} role="alert">
            {job.issue === "expired" ? <>{t("uploadExpired")} <a href="/login" target="_blank" rel="noopener noreferrer">{t("login")}</a></> : story(job.issue)}
            {job.file && <Button type="button" variant="ghost"
              onClick={() => { if (job.file) editor.uploads.start(key, nextSerial(), job.file, job.receipt); }}>{story("retryUpload")}</Button>}
          </p>
        ) : !job.image ? <p key={key} role="status">{story("uploading")}</p> : null)}
      </div>
      <label className={styles.field}>{story("summary")}
        <textarea rows={2} maxLength={350} value={item.summary} onChange={(event) => change("summary", event.currentTarget.value, event.timeStamp)} />
      </label>
      <label className={styles.field}>{story("body")}
        <textarea rows={5} maxLength={25000} value={item.body} onChange={(event) => change("body", event.currentTarget.value, event.timeStamp)} />
      </label>
      <label className={styles.field}>{story("location")}
        <input maxLength={160} value={item.location} onChange={(event) => change("location", event.currentTarget.value, event.timeStamp)} />
      </label>
      <Button type="button" variant="destructive" className="justify-self-start" onClick={onArchive}>{t("stashMemory")}</Button>
    </div>
  );
}

export function HomeMemoryConflict({ editor, resumeSave }: { editor: Editor; resumeSave: () => void }) {
  const t = useTranslations("homeEdit");
  const story = useTranslations("story");
  const [choices, setChoices] = useState<Partial<Record<MemoryField, "mine" | "latest">>>({});
  const conflict = editor.conflict;
  if (!conflict) return null;
  const change = editor.changes[conflict.id];
  const draft = change?.draft;
  const latest = conflict.latest;
  const fields = draft ? conflict.fields : ["title" as const];
  const resolve = (duplicate = false) => { editor.resolve(choices, duplicate); resumeSave(); };
  return (
    <Dialog open>
      <DialogContent className={styles.modal} data-lenis-prevent showCloseButton={false}>
        <DialogTitle>{draft?.title || change?.base?.title || t("unnamedMemory")}</DialogTitle>
        <DialogDescription>{latest ? t("conflictHint") : t("memoryAlreadyStashed")}</DialogDescription>
        {!latest && draft && <textarea readOnly aria-label={story("body")} rows={5}
          value={[draft.title, draft.date, draft.summary, draft.body, draft.location].filter(Boolean).join("\n\n")} />}
        {latest && fields.map((field) => (
          <fieldset className={styles.choices} key={field}>
            <legend>{field === "title" ? t("memoryName") : story(field)}</legend>
            {(["mine", "latest"] as const).map((choice) => {
              const memory = choice === "mine" ? draft : latest;
              return <label key={choice}><input type="radio" name={field} checked={choices[field] === choice}
                onChange={() => setChoices((previous) => ({ ...previous, [field]: choice }))} />
                <span><strong>{t(choice)}</strong>
                  {field === "images" ? memory?.images.length ? memory.images.map(({ assetId, alt }) =>
                    <PhotoChoice key={assetId} photo={{ id: assetId, alt }} />) : <PhotoChoice /> :
                    <span className={styles.memoryConflictValue}>{memory
                      ? field === "visibility" ? story(memory.visibility) : memory[field]
                      : t("stashMemory")}</span>}
                </span>
              </label>;
            })}
          </fieldset>
        ))}
        <DialogFooter>
          {latest ? <>
            <Button variant="outline" onClick={() => editor.dismissConflict()}>{story("cancel")}</Button>
            <Button disabled={fields.some((field) => !choices[field])} onClick={() => resolve()}>{story("save")}</Button>
          </> : <>
            <Button variant="outline" onClick={() => resolve()}>{t("discard")}</Button>
            <Button disabled={!draft} onClick={() => resolve(true)}>{t("saveAsNewMemory")}</Button>
          </>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
