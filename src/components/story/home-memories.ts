"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { saveHomeMemory } from "@/lib/story/actions";
import type { StoryApiResponse } from "@/lib/story/api";
import { storyPhoto, type MemoryDetail, type TimelineItem } from "@/lib/story/fields";
import { memoryFields, type EditableMemory, type MemoryField, type MemoryIndexItem } from "@/lib/story/memory-values";
import {
  acceptMemorySave, memoryPageSize, memoryProjection, mergeMemory, recordMemoryUndo, storeMemoryDrafts, withMemoryChange,
  type MemoryDrafts, type MemoryUndo, type MemoryUndoField,
} from "./home-memory-model";
import { useHomePhotoUploads } from "./home-photo-uploads";

type MemoryKey = `${string}/${string}`;
type MemoryIssue = { id: string; title: string; reason: "title" | "expired" | "failed" | "invalid" | "unusable"; assetId?: string };
type MemoryConflict = { id: string; latest: EditableMemory | null; fields: MemoryField[] };
export type HomeMemoryView = {
  ownerId: string;
  items: (TimelineItem & { draft?: boolean; preview?: string })[];
  page: number;
  more: boolean;
  editing: boolean;
  loading: boolean;
  error: boolean;
  add: () => void;
  move: (direction: "back" | "next") => void;
  edit: (id: string, button: HTMLElement) => void;
  retry: () => void;
  detail: (id: string) => MemoryDetail | undefined;
  reveal: { id: string; token: number } | null;
};

export const memoryCardSelector = (id: string) => `[data-edit-memory="${id}"]`;
const memoryTarget = (key: MemoryKey, photo: {id: string}) => ({
  selector: memoryCardSelector(key.split("/")[0]),
  url: storyPhoto(photo.id, "", 480).url,
});

async function readMemories<T>(query = "") {
  const response = await fetch(`/api/v1/story/memories/editor${query}`, { cache: "no-store" });
  if (!response.ok) throw new Error("Memory editor unavailable");
  const { data }: StoryApiResponse<T> = await response.json();
  if (!data) throw new Error("Memory editor unavailable");
  return data;
}

function blank(today: string): EditableMemory {
  return { id: crypto.randomUUID(), version: 0, title: "", date: today, visibility: "draft", summary: "", body: "", location: "", images: [] };
}

export function useHomeMemories({
  ownerId, today, root, restored, editing, guest, publicPage, nextSerial, onOpen, publish, currentMemory,
}: {
  ownerId: string; today: string; root: RefObject<HTMLDivElement | null>;
  restored: MemoryDrafts; editing: boolean; guest: boolean; publicPage: number;
  nextSerial: () => number;
  onOpen: (button?: HTMLElement) => void;
  publish: (view: HomeMemoryView | null) => void;
  currentMemory: () => string | undefined;
}) {
  const [changes, setChanges] = useState(restored);
  const drafts = useRef(changes);
  const [history, setHistory] = useState<MemoryUndo[]>([]);
  const [index, setIndex] = useState<MemoryIndexItem[] | null>(null);
  const [records, setRecords] = useState<Record<string, EditableMemory>>({});
  const available = useRef(records);
  const [page, setPage] = useState(publicPage);
  const [selected, select] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>();
  const [reveal, setReveal] = useState<HomeMemoryView["reveal"]>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [issues, setIssues] = useState<MemoryIssue[]>([]);
  const [conflict, setConflict] = useState<MemoryConflict | null>(null);
  const [relocated, setRelocated] = useState<{ id: string; title: string; date: string }[]>([]);
  const [cachedPreview, keepPreview] = useState(false);
  const working = editing && !guest;
  const order = memoryProjection(index ?? [], changes, working, working, selected, selectedDate);
  const position = Math.min(page, Math.max(0, Math.ceil(order.length / memoryPageSize) - 1));
  const pageIds = order.slice(position * memoryPageSize, (position + 1) * memoryPageSize).map(({ id }) => id);
  const item = selected ? changes[selected]?.draft ?? records[selected] ?? null : null;

  function get(id: string) {
    return drafts.current[id] ? drafts.current[id].draft : available.current[id];
  }

  function commit(draft: MemoryDrafts) {
    drafts.current = draft;
    storeMemoryDrafts(ownerId, draft);
    setChanges(draft);
  }

  function remember(id: string, field?: MemoryUndoField, at?: number) {
    const before = drafts.current[id];
    const serial = nextSerial();
    setHistory((previous) => recordMemoryUndo(previous, before, id, serial, field, at));
  }

  function change(id: string, patch: Partial<EditableMemory>, field?: MemoryUndoField, at?: number) {
    const value = get(id);
    if (!value) return;
    remember(id, field, at);
    commit(withMemoryChange(drafts.current, id, {
      base: drafts.current[id] ? drafts.current[id].base : available.current[id] ?? null,
      draft: { ...value, ...patch }, page: drafts.current[id]?.page ?? position,
    }));
    setIssues((previous) => previous.filter((issue) => issue.id !== id));
  }

  const uploads = useHomePhotoUploads<MemoryKey>(root, (key, assetId) => {
    const [id, original] = key.split("/");
    const memory = get(id);
    if (!memory || memory.images.some((image) => image.assetId === assetId && image.assetId !== original)) return null;
    const previous = memory.images.find((image) => image.assetId === original);
    if (!previous && !original.startsWith("+")) return null;
    const photo = { assetId, alt: previous?.alt ?? "" };
    const images = previous ? memory.images.map((image) => image === previous ? photo : image) : [...memory.images, photo];
    change(id, { images });
    return images[0] === photo ? { id: assetId, alt: photo.alt } : null;
  }, memoryTarget);

  function retainRecords(items: EditableMemory[]) {
    available.current = { ...available.current, ...Object.fromEntries(items.map((value) => [value.id, value])) };
    setRecords(available.current);
  }

  async function loadPage(ids: string[], refresh = false) {
    const missing = ids.filter((id) => !drafts.current[id] && (refresh || !available.current[id]));
    if (!missing.length) return;
    retainRecords(await readMemories<EditableMemory[]>(`?ids=${encodeURIComponent(missing.join(","))}`));
  }

  async function reload(refresh = false, pageNumber = position, anchor?: string) {
    setLoading(true);
    setLoadError(false);
    try {
      const fresh = await readMemories<MemoryIndexItem[]>();
      const projected = memoryProjection(fresh, drafts.current, working, working, selected, selectedDate);
      const offset = projected.findIndex(({ id }) => id === anchor);
      const target = offset >= 0 ? Math.floor(offset / memoryPageSize)
        : Math.min(pageNumber, Math.max(0, Math.ceil(projected.length / memoryPageSize) - 1));
      await loadPage(projected.slice(target * memoryPageSize, (target + 1) * memoryPageSize).map(({ id }) => id), refresh);
      setIndex(fresh);
      setPage(target);
      return fresh;
    } catch {
      setLoadError(true);
      return null;
    } finally { setLoading(false); }
  }

  const activate = useEffectEvent(() => {
    if (index === null) void reload(false, publicPage, currentMemory());
  });
  useEffect(() => { if (editing) { const frame = requestAnimationFrame(() => activate()); return () => cancelAnimationFrame(frame); } }, [editing]);

  const ensureVisible = useEffectEvent((ids: string[]) => {
    void loadPage(ids).catch(() => setLoadError(true));
  });
  const pageKey = pageIds.join(",");
  useEffect(() => {
    if (pageKey) ensureVisible(pageKey.split(","));
  }, [pageKey]);

  function open(id: string, button?: HTMLElement, locate = false) {
    onOpen(button);
    select(id);
    setSelectedDate(get(id)?.date);
    if (locate) {
      const offset = order.findIndex((entry) => entry.id === id);
      if (offset >= 0) setPage(Math.floor(offset / memoryPageSize));
      setReveal((previous) => ({ id, token: (previous?.token ?? 0) + 1 }));
    }
  }

  function close(follow = false) {
    const change = selected ? changes[selected] : undefined;
    if (follow && selected && change?.draft && change.draft.date !== selectedDate) {
      const reordered = memoryProjection(index ?? [], changes, working, working, null);
      const offset = reordered.findIndex((entry) => entry.id === selected);
      if (offset >= 0) setPage(Math.floor(offset / memoryPageSize));
      setReveal((previous) => ({ id: selected, token: (previous?.token ?? 0) + 1 }));
    }
    select(null);
    setSelectedDate(undefined);
  }

  function align(includeDrafts: boolean, edits = drafts.current) {
    const id = currentMemory();
    if (!id) return;
    const next = memoryProjection(index ?? [], edits, includeDrafts, includeDrafts, null);
    const offset = next.findIndex((entry) => entry.id === id);
    if (offset >= 0) setPage(Math.floor(offset / memoryPageSize));
  }

  function add() {
    const value = blank(today);
    remember(value.id);
    commit(withMemoryChange(drafts.current, value.id, { base: null, draft: value, page: position }));
    open(value.id);
    setReveal((previous) => ({ id: value.id, token: (previous?.token ?? 0) + 1 }));
  }

  function remove(id: string) {
    remember(id);
    for (const key of Object.keys(uploads.jobs) as MemoryKey[]) if (key.startsWith(`${id}/`)) uploads.forget(key);
    commit(withMemoryChange(drafts.current, id, {
      base: drafts.current[id] ? drafts.current[id].base : available.current[id] ?? null,
      draft: null, page: position,
    }));
    close();
  }

  async function move(direction: "back" | "next") {
    if (loading) return;
    const target = position + (direction === "next" ? 1 : -1);
    if (target < 0 || target * memoryPageSize >= order.length) return;
    setLoading(true);
    setLoadError(false);
    try {
      await loadPage(order.slice(target * memoryPageSize, (target + 1) * memoryPageSize).map(({ id }) => id));
      close();
      setPage(target);
      const first = order[target * memoryPageSize];
      if (first) setReveal((previous) => ({ id: first.id, token: (previous?.token ?? 0) + 1 }));
    } catch { setLoadError(true); }
    finally { setLoading(false); }
  }

  async function save() {
    const failures: MemoryIssue[] = [];
    let unresolved = false;
    let saved = false;
    let merged = false;
    const savedIds = new Set<string>();
    const moves: typeof relocated = [];
    const baseline = memoryProjection(index ?? [], {}, working, working, null)
      .slice(position * memoryPageSize, (position + 1) * memoryPageSize);
    const submittedThrough = history.at(-1)?.serial ?? 0;
    const selectedChange = selected ? drafts.current[selected] : undefined;
    const followEdit = selected && selectedChange?.base && selectedChange.draft &&
      selectedChange.base.date !== selectedChange.draft.date ? selected : undefined;
    setIssues([]);
    setRelocated([]);
    for (const [id] of Object.entries(drafts.current)) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const sent = drafts.current[id];
        if (!sent) break;
        const title = sent.draft?.title || sent.base?.title || "";
        if (sent.draft && !sent.draft.title.trim()) {
          failures.push({ id, title, reason: "title" });
          break;
        }
        const identity = { ownerId, id, revision: sent.base?.version ?? 0 };
        try {
          const result = await saveHomeMemory(sent.draft
            ? { ...identity, operation: "write", values: Object.fromEntries(memoryFields.map((field) => [field, sent.draft![field]])) }
            : { ...identity, operation: "archive" });
          if (result.status === "archived") {
            setConflict((previous) => previous ?? { id, latest: null, fields: [] });
            unresolved = true;
          } else if (result.status === "stale") {
            const latest = result.latest;
            const live = drafts.current[id];
            if (!live) break;
            if (!live.draft || !live.base) {
              setConflict((previous) => previous ?? { id, latest, fields: [...memoryFields] });
              unresolved = true;
              break;
            }
            const merge = mergeMemory(live.base, live.draft, latest);
            if (merge.conflicts.length) {
              setConflict((previous) => previous ?? { id, latest, fields: merge.conflicts });
              unresolved = true;
              break;
            }
            retainRecords([latest]);
            commit(withMemoryChange(drafts.current, id, { ...live, base: latest, draft: merge.merged }));
            merged = true;
            if (attempt === 4) failures.push({ id, title, reason: "failed" });
            continue;
          } else if (result.status === "saved" || result.status === "removed") {
            saved = true;
            if (result.status === "saved") {
              retainRecords([result.latest]);
              savedIds.add(id);
              if (!sent.base ? sent.page === position : sent.base.date !== result.latest.date &&
                (pageIds.includes(id) || baseline.some((entry) => entry.id === id))) {
                moves.push({ id, title: result.latest.title, date: result.latest.date });
              }
            }
            commit(acceptMemorySave(drafts.current, id, sent, result.status === "saved" ? result.latest : null));
            setHistory((previous) => previous.filter((step) => step.id !== id || step.serial > submittedThrough));
          } else {
            failures.push(result.status === "unusable" ? { id, title, reason: "unusable", assetId: result.assetId }
              : { id, title, reason: result.status });
          }
        } catch {
          failures.push({ id, title, reason: "failed" });
        }
        break;
      }
    }
    if (saved) {
      const follow = followEdit && savedIds.has(followEdit) ? followEdit : undefined;
      const fresh = await reload(true, position, follow);
      if (fresh) {
        const projection = memoryProjection(fresh, drafts.current, working, working, null);
        const offset = projection.findIndex(({ id }) => id === follow);
        const currentPage = offset >= 0 ? Math.floor(offset / memoryPageSize)
          : Math.min(position, Math.max(0, Math.ceil(projection.length / memoryPageSize) - 1));
        if (follow && offset >= 0) setReveal((previous) => ({ id: follow, token: (previous?.token ?? 0) + 1 }));
        const visible = projection.slice(currentPage * memoryPageSize, (currentPage + 1) * memoryPageSize);
        setRelocated(moves.filter(({ id }) => !visible.some((entry) => entry.id === id)));
      }
    }
    setIssues(failures);
    const invalid = failures.find(({ reason }) => reason === "title");
    if (invalid && !unresolved) open(invalid.id, undefined, true);
    return { clean: !failures.length && !unresolved && !Object.keys(drafts.current).length, merged };
  }

  function resolve(choices: Partial<Record<MemoryField, "mine" | "latest">>, duplicate = false) {
    if (!conflict) return;
    const { id, latest, fields } = conflict;
    const live = drafts.current[id];
    if (!live) { setConflict(null); return; }
    let next = drafts.current;
    if (!latest) {
      if (duplicate && live.draft) {
        const draft = { ...live.draft, id: crypto.randomUUID(), version: 0 };
        next = withMemoryChange(next, draft.id, { base: null, draft, page: position });
      }
      next = withMemoryChange(next, id);
      setIndex((previous) => previous?.filter((entry) => entry.id !== id) ?? null);
      close();
    } else if (!live.draft) {
      if (!choices.title) return;
      next = withMemoryChange(next, id, choices.title === "mine" ? { ...live, base: latest } : undefined);
    } else {
      if (fields.some((field) => !choices[field])) return;
      const draft = live.base ? mergeMemory(live.base, live.draft, latest).merged : { ...latest };
      for (const field of fields) Object.assign(draft, {
        [field]: choices[field] === "latest" ? latest[field] : live.draft[field],
      });
      next = withMemoryChange(next, id, { ...live, base: latest, draft });
    }
    if (latest) retainRecords([latest]);
    commit(next);
    setHistory((previous) => previous.filter((step) => step.id !== id));
    setConflict(null);
  }

  const cards = pageIds.flatMap((id) => {
    const value = changes[id]?.draft ?? records[id];
    if (!value) return [];
    const cover = value.images[0];
    const preview = (Object.keys(uploads.jobs) as MemoryKey[]).find((key) => {
      if (!key.startsWith(`${id}/`) || !uploads.jobs[key]?.preview) return false;
      const photo = uploads.jobs[key]?.image?.id ?? key.split("/")[1];
      return cover ? photo === cover.assetId : photo.startsWith("+");
    });
    return [{
      id, title: value.title, date: value.date, summary: value.summary, draft: value.visibility === "draft",
      cover: cover ? storyPhoto(cover.assetId, cover.alt || value.title, 480) : null,
      preview: preview ? uploads.jobs[preview]?.preview : undefined,
    }];
  });

  const more = (position + 1) * memoryPageSize < order.length;
  const view: HomeMemoryView | null = (editing || cachedPreview) && (index || loadError) ? {
    ownerId,
    items: cards, page: position, more, editing: working,
    loading, error: loadError, add, move: (direction) => void move(direction), edit: open,
    retry: () => void reload(false),
    reveal: reveal && cards.some(({ id }) => id === reveal.id) ? reveal : null,
    detail(id) {
      const value = get(id);
      if (!value) return undefined;
      const photos = value.images.map(({ assetId, alt }) => storyPhoto(assetId, alt || value.title, 1200));
      return { ...value, cover: photos[0] ?? null, photos, location: value.location || null };
    },
  } : null;
  const presentation = JSON.stringify([cards, position, more]);
  const publishView = useEffectEvent(() => publish(view));
  useLayoutEffect(() => {
    publishView();
  }, [cachedPreview, editing, guest, index, loadError, loading, ownerId, presentation, reveal, today]);

  return {
    view, changes, history, uploads, selected, item, issues, conflict, relocated, change, save, resolve, close, remove,
    dismissConflict: () => setConflict(null),
    titleFor: (id: string) => records[id]?.title,
    align,
    dirtyNow: () => Object.keys(drafts.current).length > 0 || uploads.hasPending(),
    clear() {
      align(false, {});
      commit({}); setHistory([]); setIssues([]); setConflict(null); setRelocated([]);
      uploads.clear(); keepPreview(true); close();
    },
    undo() {
      const step = history.at(-1);
      if (!step) return;
      commit(withMemoryChange(drafts.current, step.id, step.before));
      setHistory(history.slice(0, -1));
    },
  };
}
