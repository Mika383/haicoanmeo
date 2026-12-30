import { z } from "zod";
import type { StoryApiResponse } from "@/lib/story/api";
import { maxStoryImageBytes } from "@/lib/story/fields";

const reservation = z.object({ id: z.uuid(), endpoint: z.url(), fields: z.record(z.string(), z.string()) });
const photoData = z.object({ id: z.uuid(), alt: z.string(), url: z.string() });
export const photoAccept = "image/jpeg,image/png,image/webp,image/avif";

export function isSelectablePhoto(file: File, original = false) {
  return photoAccept.split(",").includes(file.type) &&
    file.size > 0 && (!original || file.size <= maxStoryImageBytes);
}

export class UploadRequestError extends Error {
  constructor(readonly status: number) {
    super("Upload request failed");
  }
}

async function uploadRequest(body: object, signal?: AbortSignal) {
  const response = await fetch("/api/v1/story/uploads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw new UploadRequestError(response.status);
  const result: StoryApiResponse<unknown> = await response.json();
  return result.data;
}

export async function uploadStoryPhoto(file: File, options: {
  receipt?: string;
  signal?: AbortSignal;
  onReceipt: (id: string) => void;
  onPhase?: (phase: "sending" | "verifying") => void;
}) {
  const { signal, onReceipt, onPhase } = options;
  let id = options.receipt;
  if (!id) {
    onPhase?.("sending");
    const signed = reservation.parse(await uploadRequest({
      operation: "reserve", bytes: file.size, mime: file.type,
    }, signal));
    const data = new FormData();
    for (const [name, value] of Object.entries(signed.fields)) data.append(name, value);
    data.append("file", file);
    const timeout = AbortSignal.timeout(90_000);
    const sent = await fetch(signed.endpoint, {
      method: "POST",
      body: data,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!sent.ok) throw new Error("Cloudinary upload failed");
    id = signed.id;
    onReceipt(id);
  }
  onPhase?.("verifying");
  return photoData.parse(await uploadRequest({ operation: "finalize", id }, signal));
}
