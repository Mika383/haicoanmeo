import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { homePhoto, type EditableHomeImage, type HomeImageValue } from "@/lib/story/fields";
import { UploadRequestError, uploadStoryPhoto } from "./photo-upload";
import { editGroups } from "./home-edit-model";

type Issue = "expired" | "uploadRateLimited" | "uploadFailed" | "cropExportFailed";
type Upload = {
  serial: number;
  file?: File;
  controller: AbortController;
  preview?: string;
  receipt?: string;
  image?: HomeImageValue;
  issue?: Issue;
};
type Uploads<Key extends string> = Partial<Record<Key, Upload>>;
type PreviewTarget<Key extends string> = (key: Key, image: HomeImageValue) => { selector: string; url: string } | null;

export const homePhotoTarget: PreviewTarget<EditableHomeImage> = (slot, image) => ({
  selector: editGroups[`photo_${slot}`].selectors[0],
  url: homePhoto(slot, image).url,
});

export function uploadIsCurrent<T>(current: T | undefined, finished: T) {
  return current === finished;
}

export function pendingPhotoUndo<Key extends string>(jobs: Uploads<Key>, afterSerial: number) {
  let latest: Key | undefined;
  for (const slot of Object.keys(jobs) as Key[]) {
    const job = jobs[slot];
    if (!job || job.image || job.issue || job.serial <= afterSerial) continue;
    latest = slot;
    afterSerial = job.serial;
  }
  return latest;
}

export function useHomePhotoUploads<Key extends string>(
  root: RefObject<HTMLDivElement | null>,
  onPhoto: (slot: Key, id: string) => HomeImageValue | null,
  target: PreviewTarget<Key>,
) {
  const current = useRef<Uploads<Key>>({});
  const [jobs, setJobs] = useState<Uploads<Key>>({});
  const hasPending = useCallback(() => (Object.keys(current.current) as Key[]).some((slot) => {
    const job = current.current[slot];
    return job && !job.image && !job.issue;
  }), []);

  function forget(slot: Key) {
    const job = current.current[slot];
    if (!job) return;
    delete current.current[slot];
    job.controller.abort();
    if (job.preview) URL.revokeObjectURL(job.preview);
    setJobs({ ...current.current });
  }

  function clear() {
    for (const slot of Object.keys(current.current) as Key[]) forget(slot);
  }

  function begin(slot: Key, serial: number) {
    forget(slot);
    const job: Upload = { serial, controller: new AbortController() };
    current.current[slot] = job;
    setJobs({ ...current.current });
    return job;
  }

  function send(slot: Key, job: Upload, file: File, receipt?: string) {
    job.file = file;
    job.preview = URL.createObjectURL(file);
    job.receipt = receipt;
    setJobs({ ...current.current });
    void uploadStoryPhoto(file, {
      receipt,
      signal: job.controller.signal,
      onReceipt: (id) => { job.receipt = id; },
    }).then((photo) => {
      if (!uploadIsCurrent(current.current[slot], job)) return;
      const uploaded = onPhoto(slot, photo.id);
      if (!uploaded) {
        forget(slot);
        return;
      }
      job.image = uploaded;
      const destination = target(slot, uploaded);
      const scene = destination ? root.current?.querySelector(destination.selector) : null;
      const url = destination ? new URL(destination.url, location.href).href : "";
      const alreadyPainted = Array.from(scene?.querySelectorAll<HTMLImageElement>("img[data-album-decoded]") ?? [])
        .some((image) => image.currentSrc === url);
      if (!destination || alreadyPainted) {
        forget(slot);
        return;
      }
      setJobs({ ...current.current });
    }).catch((error: unknown) => {
      if (!uploadIsCurrent(current.current[slot], job)) return;
      const status = error instanceof UploadRequestError ? error.status : undefined;
      if (status === 404 || status === 422) job.receipt = undefined;
      job.issue = status === 403 ? "expired" : status === 429 ? "uploadRateLimited" : "uploadFailed";
      if (job.preview) URL.revokeObjectURL(job.preview);
      job.preview = undefined;
      setJobs({ ...current.current });
    });
  }

  function start(slot: Key, serial: number, file: File, receipt?: string) {
    send(slot, begin(slot, serial), file, receipt);
  }

  async function prepare(slot: Key, serial: number, encode: () => Promise<File>) {
    const job = begin(slot, serial);
    try {
      const file = await encode();
      if (!uploadIsCurrent(current.current[slot], job)) return false;
      send(slot, job, file);
      return true;
    } catch {
      if (uploadIsCurrent(current.current[slot], job)) {
        job.issue = "cropExportFailed";
        setJobs({ ...current.current });
      }
      return false;
    }
  }

  useEffect(() => {
    const story = root.current;
    const uploads = current.current;
    const decoded = (event: Event) => {
      const image = event.target;
      if (!(image instanceof HTMLImageElement)) return;
      for (const slot of Object.keys(uploads) as Key[]) {
        const job = uploads[slot];
        const destination = job?.image ? target(slot, job.image) : null;
        if (!job || !destination || !image.closest(destination.selector) ||
          image.currentSrc !== new URL(destination.url, location.href).href) continue;
        delete uploads[slot];
        if (job.preview) URL.revokeObjectURL(job.preview);
        setJobs({ ...uploads });
      }
    };
    story?.addEventListener("album:decoded", decoded);
    return () => {
      story?.removeEventListener("album:decoded", decoded);
      for (const slot of Object.keys(uploads) as Key[]) {
        const job = uploads[slot];
        if (!job) continue;
        delete uploads[slot];
        job.controller.abort();
        if (job.preview) URL.revokeObjectURL(job.preview);
      }
    };
  }, [root, target]);

  return {
    jobs,
    start,
    prepare,
    forget,
    clear,
    pending: (Object.keys(jobs) as Key[]).filter((slot) => jobs[slot] && !jobs[slot].image && !jobs[slot].issue),
    hasPending,
  };
}
