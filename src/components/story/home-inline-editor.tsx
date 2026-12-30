"use client";

import { Eye, Pencil, Undo2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { isSameDocument, useLoadingPush } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { saveHomeProfile, saveHomeText } from "@/lib/story/actions";
import { calendarDate, editableHomeImages, homeCopyLimit, storyPhoto, type EditableHomeImage, type HomeText, type HomeTextRevision } from "@/lib/story/fields";
import { profileChanges, type ProfileAccount } from "@/lib/story/profile-values";
import { storyDate } from "@/lib/story/form-values";
import { homePhotoButton, useEditGeometry } from "./home-edit-geometry";
import {
  addUndoStep, baselineUndo, carryTyping, changedFields, dirtyGroups, editGroups, editValue, fieldValue,
  groupNames, isPhotoField, isProfileField, isProfileGroup, mergeText, photoGroups, readDraft, storeDraft, undoEdit, withField,
  type EditField, type EditGroup, type EditValue,
} from "./home-edit-model";
import { HomePhotoPanel, PhotoChoice } from "./home-photo-panel";
import { homePhotoTarget, pendingPhotoUndo, useHomePhotoUploads } from "./home-photo-uploads";
import { useHomeMemories, type HomeMemoryView } from "./home-memories";
import { readMemoryDrafts } from "./home-memory-model";
import { HomeMemoryConflict, HomeMemoryPanel, MemoryUploadNotices } from "./home-memory-panel";
import { HomeProfilePanel } from "./home-profile-panel";
import styles from "./home-inline-editor.module.css";

export type HomeEditView = {
  ownerId: string;
  text: HomeText;
  counterPublic: boolean;
  guest: boolean;
  profileEditing: boolean;
  previews?: Partial<Record<PhotoSlot, string>>;
};

type Destination = { leave: () => void };
type Scope = "home" | "profile";
type Conflict = { latest: HomeTextRevision; fields: EditField[]; scope: Scope };
type Notice = "restored" | "saved" | "merged" | "expired" | "failed" | "invalid";
type ProfileIssue = "expired" | "invalid" | "failed" | "portraitUnavailable" | "profileDuplicate" | "profilePhotosRequired";
type PhotoSlot = EditableHomeImage | "portrait";
const photoSlots = [...editableHomeImages, "portrait"] as const;
const photoTarget = (slot: PhotoSlot, image: NonNullable<ReturnType<typeof photoValue>>) => slot === "portrait"
  ? { selector: editGroups.portrait.selectors[0], url: storyPhoto(image.id).url }
  : homePhotoTarget(slot, image);
const inScope = (field: EditField, scope: Scope) => isProfileField(field) === (scope === "profile");
const dirtyScope = (base: HomeText, draft: HomeText, scope: Scope) =>
  dirtyGroups(base, draft).some((group) => isProfileGroup(group) === (scope === "profile"));
const copyScope = (text: HomeTextRevision, next: HomeTextRevision, scope: Scope) =>
  scope === "profile" ? { ...text, profile: next.profile } : { ...next, profile: text.profile };
const photoValue = (text: HomeText, field: EditField) => {
  if (isPhotoField(field)) return text.images?.[photoGroups[field]];
  return text.profile?.portraitId ? { id: text.profile.portraitId, alt: "" } : null;
};

function HomeUploadNotice({ wait, entries, retryLabel, retry }: {
  wait?: string;
  entries: { slot: PhotoSlot; issue: React.ReactNode; canRetry: boolean }[];
  retryLabel: string;
  retry: (slot: PhotoSlot) => void;
}) {
  return <>
    {wait && <p className={styles.notice} role="status">{wait}</p>}
    {entries.map(({ slot, issue, canRetry }) => issue && <div key={slot} className={styles.notice} role="alert">
      {issue} {canRetry && <Button type="button" variant="ghost" onClick={() => retry(slot)}>{retryLabel}</Button>}
    </div>)}
  </>;
}

export function HomeInlineEditor({
  ownerId, initial, account, today, root, onView, onMemoryView, publicPage, currentMemory,
}: {
  ownerId: string;
  initial: HomeTextRevision;
  account: ProfileAccount;
  today: string;
  root: RefObject<HTMLDivElement | null>;
  onView: (view: HomeEditView) => void;
  onMemoryView: (view: HomeMemoryView | null) => void;
  publicPage: number;
  currentMemory: () => string | undefined;
}) {
  const t = useTranslations("homeEdit");
  const locale = useLocale();
  const story = useTranslations("story");
  const push = useLoadingPush();
  const [restored] = useState(() => readDraft(ownerId, today, initial.images, initial.profile));
  const [restoredMemories] = useState(() => readMemoryDrafts(ownerId));
  const [editing, setEditing] = useState(Boolean(restored) || Object.keys(restoredMemories).length > 0);
  const [guest, setGuest] = useState(false);
  const [selected, select] = useState<EditGroup | null>(null);
  const [dateInput, setDateInput] = useState<string | null>(null);
  const [text, setText] = useState(() => restored ?? { base: initial, draft: initial });
  const [steps, setSteps] = useState(() => restored ? baselineUndo(restored.base, restored.draft) : []);
  const [notice, setNotice] = useState<Notice | null>(restored || Object.keys(restoredMemories).length ? "restored" : null);
  const [saving, setSaving] = useState(false);
  const [pendingFrom, setPendingFrom] = useState(0);
  const [exit, setExit] = useState<Destination | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [choices, setChoices] = useState<Partial<Record<EditField, "mine" | "latest">>>({});
  const [unusable, setUnusable] = useState<EditableHomeImage | null>(null);
  const [profileIssue, setProfileIssue] = useState<ProfileIssue | null>(null);
  const current = useRef(text);
  const inFlight = useRef(false);
  const editSerial = useRef(0);
  const groupTyping = useRef(false);
  const destination = useRef<Destination | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const lastPencil = useRef<HTMLButtonElement | null>(null);
  const launch = useRef<HTMLButtonElement>(null);
  const previewButton = useRef<HTMLButtonElement>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const mounted = useRef(true);
  function commit(base: HomeTextRevision, draft: HomeText) {
    const next = { base, draft };
    current.current = next;
    storeDraft(ownerId, base, draft);
    setText(next);
  }

  function change(field: EditField, value: EditValue, at: number, typing = field !== "start") {
    const { base, draft } = current.current;
    const previous = editValue(draft, field);
    if (previous === value || (previous && typeof previous === "object" &&
      value && typeof value === "object" && previous.id === value.id && previous.alt === value.alt)) return;
    const serial = ++editSerial.current;
    const group = typing && groupTyping.current;
    groupTyping.current = typing;
    if (isPhotoField(field) && (typeof previous !== "object" || typeof value !== "object" || previous?.id !== value?.id))
      setUnusable((slot) => slot === photoGroups[field] ? null : slot);
    if (isProfileField(field)) setProfileIssue(null);
    setSteps((history) => addUndoStep(history, draft, field, at, serial, group, typing));
    setNotice((previous) => previous === "saved" || previous === "merged" ? null : previous);
    commit(base, withField(draft, field, value));
  }

  function beginPhotoEdit() {
    groupTyping.current = false;
    return ++editSerial.current;
  }

  const uploads = useHomePhotoUploads<PhotoSlot>(root, (slot, id) => {
    if (slot === "portrait") {
      change("profile_portraitId", id, 0, false);
      return { id, alt: "" };
    }
    const { base, draft } = current.current;
    const alt = draft.images?.[slot]?.alt ?? (slot === "ending" ? base.images?.ending?.alt : "") ?? "";
    const photo = { id, alt };
    change(`photo_${slot}`, photo, 0, false);
    return photo;
  }, photoTarget);
  const memories = useHomeMemories({
    ownerId, today, root, restored: restoredMemories, editing, guest, publicPage, nextSerial: beginPhotoEdit,
    publish: onMemoryView, currentMemory,
    onOpen: (button) => {
      select(null);
      lastPencil.current = button instanceof HTMLButtonElement ? button : null;
      if (!button) setExit(null);
      requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("[data-memory-name]")?.focus({ preventScroll: true }));
    },
  });
  const { hasPending } = uploads;
  const { dirtyNow: memoryDirtyNow } = memories;
  const changed = dirtyGroups(text.base, text.draft);
  const dirty = groupNames.filter((group) => changed.includes(group) ||
    (group === "portrait" && uploads.pending.includes("portrait")) ||
    (isPhotoField(group) && uploads.pending.includes(photoGroups[group])));
  const dirtyMemories = [...new Set([...Object.keys(memories.changes), ...memories.uploads.pending.map((key) => key.split("/")[0])])];
  const dirtyCount = dirty.length + dirtyMemories.length;
  const busy = uploads.pending.length > 0 || memories.uploads.pending.length > 0;
  const selectedPhoto = selected === "portrait" ? selected : selected && isPhotoField(selected) ? photoGroups[selected] : null;
  const selectedPhotoValue = selectedPhoto === "portrait" ? photoValue(text.draft, "profile_portraitId") :
    selectedPhoto ? text.draft.images?.[selectedPhoto] : null;
  const undoFloor = saving ? pendingFrom : -1;
  const historySerial = steps.at(-1)?.serial ?? -1;
  const memorySerial = memories.history.at(-1)?.serial ?? -1;
  const latestSerial = Math.max(undoFloor, historySerial, memorySerial);
  const pendingUndo = pendingPhotoUndo(uploads.jobs, latestSerial);
  const pendingMemoryUndo = pendingPhotoUndo(memories.uploads.jobs, latestSerial);
  const canUndo = Boolean(pendingUndo || pendingMemoryUndo) || Math.max(historySerial, memorySerial) > undoFloor;

  // A refreshed Server Component may carry a newer baseline. A save response
  // still owns reconciliation while the request or a local draft is pending.
  if (!saving) {
    const refreshHome = initial.version > text.base.version && !dirty.some((group) => !isProfileGroup(group));
    const refreshProfile = (initial.profile?.version ?? 0) > (text.base.profile?.version ?? 0) && !dirty.some(isProfileGroup);
    if (refreshHome || refreshProfile) {
      const profile = refreshProfile ? initial.profile : text.base.profile;
      setText({ base: { ...(refreshHome ? initial : text.base), profile },
        draft: { ...(refreshHome ? initial : text.draft), profile: refreshProfile ? profile : text.draft.profile } });
      setSteps(steps.filter(({ field }) => isProfileField(field) ? !refreshProfile : !refreshHome));
    }
  }

  useEditGeometry(root, layer, panel, dock, editing && !guest, selected, memories.selected);

  useLayoutEffect(() => {
    if (text !== current.current) {
      current.current = text;
      groupTyping.current = false;
      storeDraft(ownerId, text.base, text.draft);
    }
    const previews: HomeEditView["previews"] = {};
    for (const slot of photoSlots) {
      const item = uploads.jobs[slot];
      const id = slot === "portrait" ? text.draft.profile?.portraitId : text.draft.images?.[slot]?.id;
      if (item?.preview && (!item.image || item.image.id === id)) previews[slot] = item.preview;
    }
    onView({ ownerId, text: text.draft, counterPublic: text.base.counterPublic, guest, profileEditing: editing && !guest, previews });
  }, [editing, guest, onView, ownerId, text, uploads.jobs]);

  useLayoutEffect(() => {
    const storyRoot = root.current;
    storyRoot?.classList.add(styles.storyWithEditor);
    return () => { storyRoot?.classList.remove(styles.storyWithEditor); };
  }, [root]);

  useLayoutEffect(() => {
    panel.current?.querySelector<HTMLElement>("textarea:not([disabled]), input:not([type=file]), [data-choose-photo]")
      ?.focus({ preventScroll: true });
  }, [selected]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const storyRoot = root.current;
    if (!editing || guest || !storyRoot) return;
    const selectPhoto = (event: MouseEvent) => {
      if (!layer.current) return;
      const target = event.target;
      if (!event.defaultPrevented && target instanceof Element &&
        target.closest("[data-own-profile] .profile-copy :is(h2, p:last-child)")) {
        layer.current.querySelector<HTMLButtonElement>('[data-edit-group="profile"]:not([hidden])')?.click();
        return;
      }
      homePhotoButton(event, storyRoot, layer.current)?.click();
    };
    storyRoot.addEventListener("click", selectPhoto);
    return () => storyRoot.removeEventListener("click", selectPhoto);
  }, [editing, guest, root]);

  function undo() {
    if (!canUndo) return;
    groupTyping.current = false;
    if (pendingMemoryUndo && (!pendingUndo || memories.uploads.jobs[pendingMemoryUndo]!.serial > uploads.jobs[pendingUndo]!.serial)) {
      memories.uploads.forget(pendingMemoryUndo);
      return;
    }
    if (pendingUndo) {
      uploads.forget(pendingUndo);
      return;
    }
    if (memorySerial > historySerial) {
      memories.undo();
      return;
    }
    const { base, draft } = current.current;
    const result = undoEdit(steps, draft);
    if (result) {
      if (isProfileField(result.field)) setProfileIssue(null);
      if (result.field === "profile_portraitId") uploads.forget("portrait");
      if (isPhotoField(result.field)) {
        const slot = photoGroups[result.field];
        if (result.draft.images?.[slot]?.id !== draft.images?.[slot]?.id) uploads.forget(slot);
        setUnusable((previous) => previous === slot ? null : previous);
      }
      setDateInput(null);
      setSteps(result.steps);
      commit(base, result.draft);
    }
  }

  function closePanel() {
    const memoryId = memories.selected;
    memories.close(true);
    select(null);
    setDateInput(null);
    groupTyping.current = false;
    requestAnimationFrame(() => {
      const pencil = lastPencil.current;
      const memory = memoryId ? root.current?.querySelector<HTMLButtonElement>(`[data-edit-memory="${memoryId}"]`) : null;
      (memory ?? (pencil?.isConnected && !pencil.hidden ? pencil : previewButton.current))?.focus({ preventScroll: true });
    });
  }

  function finishExit(target: Destination) {
    const { base } = current.current;
    commit(base, base);
    setSteps([]);
    setNotice(null);
    setUnusable(null);
    setProfileIssue(null);
    uploads.clear();
    memories.clear();
    setEditing(false);
    setGuest(false);
    select(null);
    setExit(null);
    destination.current = null;
    target.leave();
  }

  function requestExit(target: Destination) {
    if (destination.current) return;
    const { base, draft } = current.current;
    if (!dirtyGroups(base, draft).length && !memoryDirtyNow() && !hasPending() && !inFlight.current) {
      finishExit(target);
      return;
    }
    destination.current = target;
    setExit(target);
  }

  function continueEditing() {
    destination.current = null;
    setExit(null);
  }

  useEffect(() => {
    if (!editing || !dirtyCount) return;
    const guarded = () => {
      const { base, draft } = current.current;
      return hasPending() || memoryDirtyNow() || dirtyGroups(base, draft).length > 0;
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (!guarded()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const askToLeave = (leave: () => void) => {
      if (destination.current) return;
      const target = { leave };
      destination.current = target;
      setExit(target);
    };
    const follow = (event: MouseEvent) => {
      if (!guarded() || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download") ||
        isSameDocument(link.href)) return;
      const url = new URL(link.href);
      if (url.protocol !== "http:" && url.protocol !== "https:") return;
      event.preventDefault();
      event.stopPropagation();
      askToLeave(() => {
        if (url.origin === location.origin) push(`${url.pathname}${url.search}${url.hash}`);
        else location.assign(url.href);
      });
    };
    const signOut = (event: SubmitEvent) => {
      if (!guarded() || event.defaultPrevented || !(event.target instanceof HTMLFormElement) ||
        !event.target.hasAttribute("data-site-sign-out")) return;
      const form = event.target;
      event.preventDefault();
      event.stopPropagation();
      askToLeave(() => form.requestSubmit(event.submitter ?? undefined));
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", follow, true);
    document.addEventListener("submit", signOut, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", follow, true);
      document.removeEventListener("submit", signOut, true);
    };
  }, [dirtyCount, editing, hasPending, memoryDirtyNow, push]);

  useEffect(() => {
    if (!editing || guest || exit || conflict || memories.conflict) return;
    function shortcut(event: KeyboardEvent) {
      const target = event.target instanceof Element ? event.target : null;
      if (event.defaultPrevented || target?.closest("[role=dialog], [role=menu]")) return;
      if ((selected || memories.selected) && event.key === "Escape") {
        event.preventDefault();
        closePanel();
        return;
      }
      if (!canUndo || !(event.ctrlKey || event.metaKey) || event.shiftKey ||
        event.altKey || event.key.toLowerCase() !== "z" ||
        target?.closest("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      undo();
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  });

  async function saveTextPart(scope: Scope) {
    let merged = false;
    try {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        if (hasPending()) return;
        const { base, draft } = current.current;
        if (!dirtyScope(base, draft, scope)) return { clean: true, merged };
        if (scope === "profile" && (!base.profile || !draft.profile)) return;

        groupTyping.current = false;
        const cutoff = editSerial.current;
        setPendingFrom(cutoff);
        const home = scope === "home"
          ? await saveHomeText({ ownerId, version: base.version, ...changedFields(base, draft) }) : null;
        const profile = scope === "profile" && base.profile && draft.profile
          ? await saveHomeProfile({ ownerId, version: base.profile.version, patch: profileChanges(base.profile, draft.profile) }) : null;
        if (!mounted.current) return;
        const live = current.current;
        const latest = home && "latest" in home ? { ...home.latest, profile: live.base.profile }
          : profile && "latest" in profile ? { ...live.base, profile: profile.latest } : undefined;
        if (!latest) {
          if (home && !("latest" in home)) {
            if (home.status === "unusable") setUnusable(home.slot);
            else setNotice(home.status);
          }
          if (profile && !("latest" in profile)) {
            const reason = profile.status;
            setProfileIssue(reason === "unusable" ? "portraitUnavailable" : reason === "duplicate" ? "profileDuplicate"
              : reason === "detailImages" ? "profilePhotosRequired" : reason);
          }
          return;
        }
        const target = scope === "profile" ? { ...live.draft, profile: latest.profile } : { ...latest, profile: live.draft.profile };
        if ((home ?? profile)?.status === "saved") {
          const next = carryTyping(draft, live.draft, target, scope);
          commit(latest, next);
          setSteps((history) => history.filter((step) => !inScope(step.field, scope) || step.serial > cutoff));
          return { clean: !dirtyScope(latest, next, scope), merged };
        }
        const merge = mergeText(base, live.draft, target, scope);
        if (merge.conflicts.length) {
          setConflict((old) => old ?? { latest, fields: merge.conflicts, scope });
          setChoices({});
          return;
        }
        commit(latest, merge.merged);
        resetScopeUndo(latest, merge.merged, scope);
        merged = true;
      }
      if (scope === "profile") setProfileIssue("failed");
      else setNotice("failed");
    } catch {
      if (mounted.current) {
        if (scope === "profile") setProfileIssue("failed");
        else setNotice("failed");
      }
    }
    return undefined;
  }

  function resetScopeUndo(base: HomeText, draft: HomeText, scope: Scope) {
    const baseline = baselineUndo(base, draft).filter(({ field }) => inScope(field, scope));
    setSteps((history) => [...baseline, ...history.filter(({ field }) => !inScope(field, scope))]);
  }

  async function save(after: Destination | null = null, merged = false) {
    if (inFlight.current || hasPending() || memories.uploads.hasPending()) return;
    inFlight.current = true;
    setSaving(true);
    setPendingFrom(editSerial.current);
    setNotice(null);
    setUnusable(null);
    setProfileIssue(null);
    try {
      const homeSaved = await saveTextPart("home");
      if (!mounted.current) return;
      const profileSaved = await saveTextPart("profile");
      if (!mounted.current) return;
      const memoriesSaved = await memories.save();
      if (!mounted.current || !homeSaved?.clean || !profileSaved?.clean || !memoriesSaved.clean || hasPending() || memoryDirtyNow() ||
        dirtyGroups(current.current.base, current.current.draft).length) return;
      if (after) finishExit(after);
      else setNotice(merged || homeSaved.merged || profileSaved.merged || memoriesSaved.merged ? "merged" : "saved");
    } finally {
      inFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  function resolve() {
    if (!conflict || conflict.fields.some((field) => !choices[field])) return;
    const { base, draft } = current.current;
    const { scope } = conflict;
    const latest = copyScope(base, conflict.latest, scope);
    const target = scope === "profile" ? { ...draft, profile: latest.profile } : { ...latest, profile: draft.profile };
    let { merged } = mergeText(base, draft, target, scope);
    for (const field of conflict.fields) {
      if (choices[field] === "latest") merged = withField(merged, field, editValue(latest, field));
    }
    commit(latest, merged);
    resetScopeUndo(latest, merged, scope);
    setConflict(null);
    void save(destination.current, true);
  }

  const fieldLabel = (field: EditField) => field.startsWith("public_") ? t("showProfileField", { field: story(field.slice(7)) })
    : isProfileField(field) ? story(field.slice(8)) : t(field === "start" ? "date" :
    field.endsWith("Accent") ? "accent" : field.endsWith("Note") ? "note" : "line");
  const describeChoice = (value: EditValue, field: EditField) => typeof value === "boolean"
    ? t(value ? "profileFieldShown" : "profileFieldHidden") : (typeof value === "string" ? value.trim() : "") ||
    (isProfileField(field) ? t("emptyProfileField") : field === "start" ? story("counterEmpty") : story(field));
  const noticeContent = notice && (
    <p className={styles.notice} role={["expired", "invalid", "failed"].includes(notice) ? "alert" : "status"}>
      {t(notice)} {notice === "expired" && <a href="/login" target="_blank" rel="noopener noreferrer">{t("login")}</a>}
    </p>
  );
  const profileNotice = profileIssue && <p className={styles.notice} role="alert">
    {t(profileIssue === "portraitUnavailable" || profileIssue === "profileDuplicate" ? "groups.portrait" : "groups.profile")} · {t(profileIssue)}
    {profileIssue === "expired" && <> <a href="/login" target="_blank" rel="noopener noreferrer">{t("login")}</a></>}
  </p>;
  const photoLabel = (slot: PhotoSlot) => t(slot === "portrait" ? "groups.portrait" : `groups.photo_${slot}`);
  const uploadIssues = (slot: PhotoSlot) => {
    if (unusable === slot) return <span>{t("photoUnavailable", { photo: t(`groups.photo_${slot}`) })}</span>;
    const issue = uploads.jobs[slot]?.issue;
    if (issue === "expired") return <span>{t("uploadExpired")} <a href="/login" target="_blank" rel="noopener noreferrer">{t("login")}</a></span>;
    if (issue) return <span>{photoLabel(slot)} · {story(issue)}</span>;
    return null;
  };
  const retryPhoto = (slot: PhotoSlot) => {
    const job = uploads.jobs[slot];
    if (job?.issue && job.file) uploads.start(slot, beginPhotoEdit(), job.file, job.receipt);
  };
  const allUploadEntries = photoSlots.map((slot) => ({
    slot, issue: uploadIssues(slot), canRetry: Boolean(uploads.jobs[slot]?.issue && uploads.jobs[slot]?.file),
  }));
  const noticeProps = { wait: busy ? story("waitForUploads") : undefined, retryLabel: story("retryUpload"), retry: retryPhoto };
  const sideUploadEntries = allUploadEntries.filter(({ slot }) => slot !== selectedPhoto);

  return createPortal(
    <div className={styles.layer} ref={layer}>
      {editing && !guest && groupNames.map((group) => (
        <button key={group} hidden type="button" className={styles.spot} data-edit-group={group}
          data-photo-spot={isPhotoField(group) ? "" : undefined}
          aria-label={t("editGroup", { group: t(`groups.${group}`) })}
          aria-haspopup="dialog" aria-expanded={selected === group}
          onClick={(event) => {
            lastPencil.current = event.currentTarget;
            groupTyping.current = false;
            setDateInput(null);
            memories.close();
            select(group);
          }}>
          <span className={styles.pencil}><Pencil size={14} aria-hidden="true" />
            {group === "photo_ending" && t("backgroundPhoto")}
          </span>
        </button>
      ))}
      {editing && !guest && (selected || memories.selected) && (
        <section ref={panel} key={memories.selected ?? selected} data-memory-panel={memories.selected || selected === "profile" ? "" : undefined}
          data-profile-panel={selected === "profile" ? "" : undefined} className={styles.panel} role="dialog" aria-labelledby="home-edit-title"
          data-lenis-prevent onBlur={(event) => {
            if (event.target.matches("textarea, input")) groupTyping.current = false;
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Escape") {
              event.preventDefault();
              closePanel();
            }
          }}>
          <header className={styles.panelHead}>
            <h2 id="home-edit-title">{memories.selected ? memories.item?.title || t("unnamedMemory") : t(`groups.${selected}`)}</h2>
            {selected === "profile" && <Button type="button" variant="ghost" size="icon" className={styles.mobileOnly}
              disabled={!canUndo} aria-label={t("undo")} onClick={undo}><Undo2 aria-hidden="true" /></Button>}
            <Button type="button" variant="ghost" size="icon" onClick={closePanel} aria-label={story("close")}>
              <X aria-hidden="true" />
            </Button>
          </header>
          {selected === "profile" && text.draft.profile ? <HomeProfilePanel account={account} draft={text.draft.profile} change={change} />
          : memories.selected ? <HomeMemoryPanel editor={memories} root={root} nextSerial={beginPhotoEdit} onArchive={() => { if (memories.selected) memories.remove(memories.selected); closePanel(); }} /> : selectedPhoto ? <HomePhotoPanel
            slot={selectedPhoto}
            storyRoot={root}
            title={photoLabel(selectedPhoto)}
            photo={selectedPhotoValue}
            preview={!uploads.jobs[selectedPhoto]?.image ||
              uploads.jobs[selectedPhoto]?.image?.id === selectedPhotoValue?.id
              ? uploads.jobs[selectedPhoto]?.preview : undefined}
            busy={uploads.pending.includes(selectedPhoto)}
            issue={uploadIssues(selectedPhoto)}
            retry={uploads.jobs[selectedPhoto]?.issue && uploads.jobs[selectedPhoto]?.file ? () => retryPhoto(selectedPhoto) : undefined}
            onUpload={(encode) => uploads.prepare(selectedPhoto, beginPhotoEdit(), encode)}
            onCaption={selectedPhoto === "portrait" ? undefined : (alt, at) => {
              const value = current.current.draft.images?.[selectedPhoto];
              if (value) change(`photo_${selectedPhoto}`, { ...value, alt }, at);
            }}
            onRemove={() => {
              uploads.forget(selectedPhoto);
              change(selectedPhoto === "portrait" ? "profile_portraitId" : `photo_${selectedPhoto}`, null, 0, false);
            }}
          /> : selected && editGroups[selected].fields.map((field) => !isPhotoField(field) && !isProfileField(field) && (
            <label className={styles.field} key={field}>
              <span>{fieldLabel(field)}</span>
              {field === "start" ? (
                <input type="date" required min="0100-01-01" max={today} value={dateInput ?? text.draft.start}
                  aria-invalid={dateInput !== null} aria-describedby={dateInput !== null ? "home-edit-date-help" : undefined}
                  onBlur={() => setDateInput(null)}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value <= today && storyDate.safeParse(value).success) {
                      setDateInput(null);
                      change(field, value, event.timeStamp);
                    } else setDateInput(value);
                  }} />
              ) : (
                <textarea rows={2} maxLength={homeCopyLimit} value={fieldValue(text.draft, field)}
                  placeholder={story(field)} onChange={(event) => change(field, event.target.value, event.timeStamp)} />
              )}
            </label>
          ))}
          {selected === "start" && dateInput !== null && <p className={styles.hint} id="home-edit-date-help">{t("dateHint")}</p>}
          {selected === "start" ? !text.base.counterPublic && (
            <p className={styles.hint}>{t("counterPrivate")} <a href="/manage/home">{t("manageHome")}</a></p>
          ) : selected !== "profile" && !selectedPhoto && !memories.selected && <p className={styles.hint}>{t("copyHint")}</p>}
          {noticeContent && <div className={styles.mobileOnly}>{noticeContent}</div>}
          {profileNotice && <div className={styles.mobileOnly}>{profileNotice}</div>}
          {!exit && (selected !== "profile" || busy || sideUploadEntries.some(({ issue }) => issue)) &&
            <div className={styles.mobileOnly}><HomeUploadNotice {...noticeProps} entries={sideUploadEntries} /></div>}
          {selected !== "profile" && <Button type="button" variant="outline" className={styles.mobileOnly} disabled={!canUndo} onClick={undo}>
            <Undo2 aria-hidden="true" /> {t("undo")}
          </Button>}
        </section>
      )}
      <div ref={dock} className={styles.dock} data-panel-open={Boolean(selected || memories.selected)} data-lenis-prevent>
        {!guest && noticeContent}
        {!guest && profileNotice}
        {memories.issues.map(({ id, title, reason, assetId }) => {
          const photo = memories.changes[id]?.draft?.images.findIndex((image) => image.assetId === assetId) ?? -1;
          return <p key={id} className={styles.notice} role="alert">
            {title || t("unnamedMemory")} · {reason === "unusable" && photo >= 0
              ? t("memoryPhotoUnavailableAt", { number: photo + 1 })
              : reason === "invalid" ? story("invalid")
              : t(reason === "title" ? "memoryTitleRequired" : reason === "unusable" ? "memoryPhotoUnavailable" : reason)}
            {reason === "expired" && <> <a href="/login" target="_blank" rel="noopener noreferrer">{t("login")}</a></>}
          </p>;
        })}
        {memories.relocated.map(({ id, title, date }) => <p key={id} className={styles.notice} role="status">
          {t("memoryMoved", { title, date: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(calendarDate(date)) })}
        </p>)}
        {editing && !exit && <HomeUploadNotice {...noticeProps} entries={sideUploadEntries} />}
        {editing && !exit && <MemoryUploadNotices editor={memories} nextSerial={beginPhotoEdit} />}
        {!editing ? (
          <Button ref={launch} className={styles.launch} onClick={() => {
            memories.align(true);
            setEditing(true);
            requestAnimationFrame(() => previewButton.current?.focus({ preventScroll: true }));
          }}><Pencil aria-hidden="true" />{t("edit")}</Button>
        ) : guest ? (
          <div className={styles.toolbar} role="region" aria-label={t("preview")}>
            <span>{t("guestView")}</span>
            <Button ref={resumeButton} onClick={() => {
              memories.align(true);
              setGuest(false);
              requestAnimationFrame(() => previewButton.current?.focus({ preventScroll: true }));
            }}>{t("resume")}</Button>
          </div>
        ) : (
          <div className={styles.toolbar} role="region" aria-label={t("edit")}>
            <span className={styles.count}>{t("dirty", { count: dirtyCount })}</span>
            <Button type="button" size="icon" variant="ghost" disabled={!canUndo} onClick={undo} aria-label={t("undo")} title={t("undo")}>
              <Undo2 aria-hidden="true" />
            </Button>
            <Button ref={previewButton} type="button" variant="ghost" onClick={() => {
              select(null);
              memories.close();
              memories.align(false);
              setGuest(true);
              groupTyping.current = false;
              requestAnimationFrame(() => resumeButton.current?.focus({ preventScroll: true }));
            }} aria-label={t("preview")} title={t("preview")}>
              <Eye aria-hidden="true" /><span className={styles.previewLabel}>{t("preview")}</span>
            </Button>
            <Button type="button" disabled={!dirtyCount || saving || busy} onClick={() => void save()}>
              {busy ? story("uploading") : saving ? story("savingChanges") : story("save")}
            </Button>
            <Button type="button" size="icon" variant="ghost" disabled={saving} aria-label={t("exit")} title={t("exit")}
              onClick={() => requestExit({ leave: () => requestAnimationFrame(() => launch.current?.focus({ preventScroll: true })) })}>
              <X aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      <Dialog open={Boolean(exit) && !conflict && !memories.conflict} onOpenChange={(open) => { if (!open && !saving) continueEditing(); }}>
        <DialogContent className={styles.modal} data-lenis-prevent showCloseButton={false}
          onEscapeKeyDown={(event) => { if (saving) event.preventDefault(); }}>
          <DialogTitle>{t("leaveTitle")}</DialogTitle>
          <DialogDescription>{t("leaveList")}</DialogDescription>
          <ul className={styles.list}>{dirty.map((group) => <li key={group}>{t(`groups.${group}`)}</li>)}{dirtyMemories.map((id) => <li key={id}>{memories.changes[id]?.draft?.title || memories.changes[id]?.base?.title || t("unnamedMemory")}</li>)}</ul>
          {noticeContent}
          {profileNotice}
          <HomeUploadNotice {...noticeProps} entries={allUploadEntries} />
          <DialogFooter>
            <Button variant="ghost" disabled={saving} onClick={() => { if (exit) finishExit(exit); }}>{t("discard")}</Button>
            <Button variant="outline" disabled={saving} onClick={continueEditing}>{t("resume")}</Button>
            <Button disabled={saving || busy} onClick={() => void save(exit)}>{saving ? story("savingChanges") : t("saveExit")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {memories.conflict && !conflict && <HomeMemoryConflict key={memories.conflict.id} editor={memories} resumeSave={() => void save(destination.current, true)} />}
      <Dialog open={Boolean(conflict)} onOpenChange={(open) => { if (!open) setConflict(null); }}>
        <DialogContent className={styles.modal} data-lenis-prevent showCloseButton={false}>
          <DialogTitle>{t("conflictTitle")}</DialogTitle>
          <DialogDescription>{t("conflictHint")}</DialogDescription>
          {conflict?.fields.map((field) => {
            const photo = isPhotoField(field) || field === "profile_portraitId";
            return <fieldset key={field} className={styles.choices} data-photo-choice={photo ? "" : undefined}>
              <legend>{t(`groups.${groupNames.find((group) => editGroups[group].fields.some((item) => item === field))}`)}
                {!photo && <> · {fieldLabel(field)}</>}
              </legend>
              {(["mine", "latest"] as const).map((choice) => (
                <label key={choice}>
                  <input type="radio" name={`conflict-${field}`} checked={choices[field] === choice}
                    onChange={() => setChoices((previous) => ({ ...previous, [field]: choice }))} />
                  <span><strong>{t(photo ? (choice === "mine" ? "minePhoto" : "latestPhoto") : choice)}</strong>
                    {photo ? <PhotoChoice photo={photoValue(choice === "mine" ? text.draft : conflict.latest, field)} /> :
                      <span>{describeChoice(editValue(choice === "mine" ? text.draft : conflict.latest, field), field)}</span>}
                  </span>
                </label>
              ))}
            </fieldset>;
          })}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConflict(null)}>{story("cancel")}</Button>
            <Button disabled={busy || !conflict || conflict.fields.some((field) => !choices[field])} onClick={resolve}>{story("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>,
    document.body,
  );
}
