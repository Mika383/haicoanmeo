import { z } from "zod";
import { homeCopyLimit, homeCopySlots, type HomeText, type HomeTextPatch, type HomeTextRevision } from "@/lib/story/fields";
import { storyDate } from "@/lib/story/form-values";

export const editGroups = {
  welcome: { fields: ["welcome", "welcomeAccent"], selectors: ["#welcome-title"] },
  about: { fields: ["about", "aboutAccent"], selectors: ["#about-us-title span", "#about-us-title em"] },
  counter: { fields: ["counter", "counterAccent"], selectors: ["#counter-title"] },
  start: { fields: ["start"], selectors: [".counter-values", ".counter-inner > .date-note"] },
  timeline: { fields: ["timeline", "timelineAccent"], selectors: ["#timeline-title"] },
  ending: { fields: ["ending", "endingAccent", "endingNote"], selectors: ["#ending-title", "#ending-title + p"] },
  thanks: { fields: ["thanks", "thanksAccent", "thanksNote"], selectors: ["#thanks-title", "#thanks-title + p"] },
} as const;

export type EditGroup = keyof typeof editGroups;
export type EditField = (typeof editGroups)[EditGroup]["fields"][number];
export const groupNames = Object.keys(editGroups) as EditGroup[];
const fields = [...homeCopySlots, "start"] as const;

export function fieldValue(text: HomeText, field: EditField) {
  return field === "start" ? text.start : text.copy[field] ?? "";
}

export function withField(text: HomeText, field: EditField, value: string): HomeText {
  return field === "start"
    ? { start: value, copy: text.copy }
    : { start: text.start, copy: { ...text.copy, [field]: value } };
}

function sameValue(first: HomeText, second: HomeText, field: EditField) {
  return fieldValue(first, field).trim() === fieldValue(second, field).trim();
}

export function dirtyGroups(base: HomeText, draft: HomeText) {
  return groupNames.filter((name) =>
    editGroups[name].fields.some((field) => !sameValue(base, draft, field)),
  );
}

export function changedFields(base: HomeText, draft: HomeText): HomeTextPatch {
  const copy = Object.fromEntries(
    homeCopySlots.filter((field) => !sameValue(base, draft, field))
      .map((field) => [field, fieldValue(draft, field).trim()]),
  );
  return {
    ...(Object.keys(copy).length > 0 && { copy }),
    ...(base.start !== draft.start && { start: draft.start }),
  };
}

export function mergeText(base: HomeText, draft: HomeText, latest: HomeText) {
  const conflicts: EditField[] = [];
  let merged: HomeText = latest;
  for (const field of fields) {
    if (sameValue(base, draft, field)) continue;
    if (!sameValue(base, latest, field) && !sameValue(draft, latest, field)) {
      conflicts.push(field);
    }
    merged = withField(merged, field, fieldValue(draft, field));
  }
  return { merged, conflicts };
}

export function carryTyping(sent: HomeText, draft: HomeText, latest: HomeText) {
  let result = latest;
  for (const field of fields) {
    if (fieldValue(sent, field) !== fieldValue(draft, field)) {
      result = withField(result, field, fieldValue(draft, field));
    }
  }
  return result;
}

type UndoStep = { field: EditField; value: string; at: number; serial: number };

export function addUndoStep(
  steps: UndoStep[], draft: HomeText, field: EditField, at: number, serial: number, group: boolean,
) {
  const last = steps.at(-1);
  if (group && last?.field === field && at - last.at <= 700)
    return [...steps.slice(0, -1), { ...last, at, serial }];
  return [...steps.slice(-99), { field, value: fieldValue(draft, field), at, serial }];
}

export function undoEdit(steps: UndoStep[], draft: HomeText) {
  const last = steps.at(-1);
  return last && {
    steps: steps.slice(0, -1),
    draft: withField(draft, last.field, last.value),
  };
}

export function baselineUndo(base: HomeText, draft: HomeText): UndoStep[] {
  return fields.filter((field) => !sameValue(base, draft, field))
    .map((field) => ({ field, value: fieldValue(base, field), at: 0, serial: 0 }));
}

const textShape = {
  copy: z.partialRecord(z.enum(homeCopySlots), z.string().max(homeCopyLimit)),
  start: z.union([storyDate, z.literal("")]),
};
const storedDraft = z.strictObject({
  ownerId: z.string(),
  base: z.strictObject({ ...textShape, version: z.number().int().nonnegative(), counterPublic: z.boolean() }),
  draft: z.strictObject(textShape),
});

export function decodeDraft(raw: string, ownerId: string, today: string) {
  try {
    const parsed = storedDraft.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.ownerId !== ownerId) return null;
    const { base, draft } = parsed.data;
    if (draft.start !== base.start && (!draft.start || draft.start > today)) return null;
    return dirtyGroups(base, draft).length ? { base, draft } : null;
  } catch {
    return null;
  }
}

export function readDraft(ownerId: string, today: string) {
  try {
    const raw = sessionStorage.getItem(draftKey(ownerId));
    return raw ? decodeDraft(raw, ownerId, today) : null;
  } catch {
    return null;
  }
}

function draftKey(ownerId: string) {
  return `home-text-draft:${ownerId}`;
}

export function storeDraft(ownerId: string, base: HomeTextRevision, draft: HomeText) {
  try {
    if (dirtyGroups(base, draft).length)
      sessionStorage.setItem(draftKey(ownerId), JSON.stringify({ ownerId, base, draft }));
    else sessionStorage.removeItem(draftKey(ownerId));
  } catch {
    // Editing and saving can continue when tab storage is unavailable.
  }
}
