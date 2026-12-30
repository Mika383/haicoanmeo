import { z } from "zod";
import { storyDate } from "@/lib/story/form-values";
import { memoryFields, sameMemory, sameMemoryField, type EditableMemory, type MemoryField, type MemoryIndexItem } from "@/lib/story/memory-values";

export type MemoryChange = { base: EditableMemory | null; draft: EditableMemory | null; page: number };
export type MemoryDrafts = Record<string, MemoryChange>;
export type MemoryUndoField = MemoryField | `images:${string}`;
export type MemoryUndo = { id: string; before?: MemoryChange; serial: number; field?: MemoryUndoField; at: number };
export const memoryPageSize = 12;

export function withMemoryChange(ledger: MemoryDrafts, id: string, change?: MemoryChange) {
  const next = { ...ledger };
  if (!change || (!change.base && !change.draft) ||
    (change.base && change.draft && sameMemory(change.base, change.draft))) {
    delete next[id];
  } else next[id] = change;
  return next;
}

export function recordMemoryUndo(
  history: MemoryUndo[], before: MemoryChange | undefined, id: string, serial: number,
  field?: MemoryUndoField, at = 0,
) {
  const last = history.at(-1);
  if (field && last?.id === id && last.field === field && serial === last.serial + 1 && at >= last.at && at - last.at <= 700)
    return [...history.slice(0, -1), { ...last, serial, at }];
  return [...history.slice(-99), { id, before, serial, field, at }];
}

export function memoryProjection(
  index: MemoryIndexItem[], changes: MemoryDrafts, includeDrafts: boolean, working: boolean,
  selected: string | null, selectedDate?: string,
) {
  const items = new Map(index.map((item) => [item.id, item]));
  const additions = new Map<number, MemoryIndexItem[]>();
  const byDate = (a: MemoryIndexItem, b: MemoryIndexItem) =>
    a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  for (const [id, { base, draft, page }] of Object.entries(changes)) {
    if (!draft) {
      items.delete(id);
      continue;
    }
    if (!includeDrafts && draft.visibility === "draft") {
      items.delete(id);
      continue;
    }
    const entry = { ...draft, date: working && id === selected ? selectedDate ?? base?.date ?? draft.date : draft.date };
    if (working && !base) {
      const pageItems = additions.get(page) ?? [];
      pageItems.push(entry);
      additions.set(page, pageItems);
      items.delete(id);
    } else items.set(id, entry);
  }
  const result = [...items.values()].filter((item) => includeDrafts || item.visibility === "public").sort(byDate);
  for (const [page, added] of [...additions].sort(([a], [b]) => a - b)) {
    const start = Math.min(result.length, page * memoryPageSize);
    const existing = result.slice(start, start + memoryPageSize);
    const retained = Math.max(0, memoryPageSize - added.length);
    // Keep new cards on the working page while maintaining its date order.
    const visible = [...existing.slice(0, retained), ...added].sort(byDate);
    result.splice(start, existing.length, ...visible, ...existing.slice(retained));
  }
  return result;
}

export function mergeMemory(base: EditableMemory, draft: EditableMemory, latest: EditableMemory) {
  const merged = { ...latest };
  const conflicts: MemoryField[] = [];
  for (const field of memoryFields) {
    if (sameMemoryField(base, draft, field)) continue;
    if (!sameMemoryField(base, latest, field) && !sameMemoryField(draft, latest, field)) conflicts.push(field);
    Object.assign(merged, { [field]: draft[field] });
  }
  return { merged, conflicts };
}

export function acceptMemorySave(
  changes: MemoryDrafts, id: string, sent: MemoryChange, latest: EditableMemory | null,
) {
  const current = changes[id];
  if (current === sent || !latest) return withMemoryChange(changes, id);
  if (!current) return withMemoryChange(changes, id, { base: latest, draft: sent.base, page: sent.page });
  if (!sent.draft || !current.draft) return withMemoryChange(changes, id, { ...current, base: latest });
  return withMemoryChange(changes, id, {
    ...current, base: latest, draft: mergeMemory(sent.draft, current.draft, latest).merged,
  });
}

const storedMemory = z.strictObject({
  id: z.uuid(), version: z.number().int().nonnegative(), date: storyDate,
  title: z.string().max(150), summary: z.string().max(350), body: z.string().max(25_000),
  location: z.string().max(160), visibility: z.enum(["draft", "public"]),
  images: z.array(z.strictObject({ assetId: z.uuid(), alt: z.string().max(220) })),
});
const storage = z.record(z.uuid(), z.strictObject({
  base: storedMemory.nullable(), draft: storedMemory.nullable(), page: z.number().int().nonnegative(),
}));

export function decodeMemoryDrafts(raw: string): MemoryDrafts {
  try {
    const parsed = storage.safeParse(JSON.parse(raw));
    if (!parsed.success) return {};
    return Object.fromEntries(Object.entries(parsed.data).filter(([id, { base, draft }]) =>
      (base || draft) && (!base || base.id === id) && (!draft || draft.id === id),
    ));
  } catch { return {}; }
}

export function readMemoryDrafts(owner: string) {
  try { return decodeMemoryDrafts(sessionStorage.getItem(`home-memories:${owner}`) ?? "{}"); }
  catch { return {}; }
}

export function storeMemoryDrafts(owner: string, drafts: MemoryDrafts) {
  try {
    const key = `home-memories:${owner}`;
    if (Object.keys(drafts).length) sessionStorage.setItem(key, JSON.stringify(drafts));
    else sessionStorage.removeItem(key);
  } catch { /* Editing can continue when storage is unavailable. */ }
}
