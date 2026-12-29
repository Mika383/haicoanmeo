"use client";

import { Eye, Pencil, Undo2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { isSameDocument, useLoadingPush } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { saveHomeText } from "@/lib/story/actions";
import { homeCopyLimit, type HomeText, type HomeTextRevision } from "@/lib/story/fields";
import { storyDate } from "@/lib/story/form-values";
import { useEditGeometry } from "./home-edit-geometry";
import {
  addUndoStep, baselineUndo, carryTyping, changedFields, dirtyGroups, editGroups, fieldValue,
  groupNames, mergeText, readDraft, storeDraft, undoEdit, withField,
  type EditField, type EditGroup,
} from "./home-edit-model";
import styles from "./home-inline-editor.module.css";

export type HomeEditView = {
  ownerId: string;
  text: HomeText;
  counterPublic: boolean;
  guest: boolean;
};

type Destination = { leave: () => void };
type Conflict = { latest: HomeTextRevision; fields: EditField[] };
type Notice = "restored" | "saved" | "merged" | "expired" | "failed" | "invalid";

export function HomeInlineEditor({
  ownerId, initial, today, root, onView,
}: {
  ownerId: string;
  initial: HomeTextRevision;
  today: string;
  root: RefObject<HTMLDivElement | null>;
  onView: (view: HomeEditView) => void;
}) {
  const t = useTranslations("homeEdit");
  const story = useTranslations("story");
  const push = useLoadingPush();
  const [restored] = useState(() => readDraft(ownerId, today));
  const [editing, setEditing] = useState(Boolean(restored));
  const [guest, setGuest] = useState(false);
  const [selected, select] = useState<EditGroup | null>(null);
  const [dateInput, setDateInput] = useState<string | null>(null);
  const [text, setText] = useState(() => restored ?? { base: initial, draft: initial });
  const [steps, setSteps] = useState(() => restored ? baselineUndo(restored.base, restored.draft) : []);
  const [notice, setNotice] = useState<Notice | null>(restored ? "restored" : null);
  const [saving, setSaving] = useState(false);
  const [pendingFrom, setPendingFrom] = useState(0);
  const [exit, setExit] = useState<Destination | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [choices, setChoices] = useState<Partial<Record<EditField, "mine" | "latest">>>({});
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
  const dirty = dirtyGroups(text.base, text.draft);
  const canUndo = steps.length > 0 && (!saving || (steps.at(-1)?.serial ?? 0) > pendingFrom);

  // A refreshed Server Component may carry a newer baseline. A save response
  // still owns reconciliation while the request or a local draft is pending.
  if (!saving && !dirty.length && initial.version > text.base.version) {
    setText({ base: initial, draft: initial });
    setSteps([]);
  }

  useEditGeometry(root, layer, panel, dock, editing && !guest, selected);

  useLayoutEffect(() => {
    if (text.base.version > current.current.base.version) {
      current.current = text;
      groupTyping.current = false;
      storeDraft(ownerId, text.base, text.draft);
    }
    onView({ ownerId, text: text.draft, counterPublic: text.base.counterPublic, guest });
  }, [guest, onView, ownerId, text]);

  useLayoutEffect(() => {
    panel.current?.querySelector<HTMLElement>("textarea, input")?.focus({ preventScroll: true });
  }, [selected]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function commit(base: HomeTextRevision, draft: HomeText) {
    const next = { base, draft };
    current.current = next;
    storeDraft(ownerId, base, draft);
    setText(next);
  }

  function change(field: EditField, value: string, at: number) {
    const { base, draft } = current.current;
    if (fieldValue(draft, field) === value) return;
    const serial = ++editSerial.current;
    const group = groupTyping.current;
    groupTyping.current = field !== "start";
    setSteps((history) => addUndoStep(history, draft, field, at, serial, group));
    setNotice((previous) => previous === "saved" || previous === "merged" ? null : previous);
    commit(base, withField(draft, field, value));
  }

  function undo() {
    if (!canUndo) return;
    const { base, draft } = current.current;
    const result = undoEdit(steps, draft);
    if (result) {
      groupTyping.current = false;
      setDateInput(null);
      setSteps(result.steps);
      commit(base, result.draft);
    }
  }

  function closePanel() {
    select(null);
    setDateInput(null);
    groupTyping.current = false;
    requestAnimationFrame(() => {
      const pencil = lastPencil.current;
      (pencil && !pencil.hidden ? pencil : previewButton.current)?.focus({ preventScroll: true });
    });
  }

  function finishExit(target: Destination) {
    const { base } = current.current;
    commit(base, base);
    setSteps([]);
    setNotice(null);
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
    if (!dirtyGroups(base, draft).length && !inFlight.current) {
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
    if (!editing || !dirty.length) return;
    const guarded = () => {
      const { base, draft } = current.current;
      return dirtyGroups(base, draft).length > 0;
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
  }, [dirty.length, editing, push]);

  useEffect(() => {
    if (!editing || guest || exit || conflict) return;
    function shortcut(event: KeyboardEvent) {
      const target = event.target instanceof Element ? event.target : null;
      if (event.defaultPrevented || target?.closest("[role=dialog], [role=menu]")) return;
      if (selected && event.key === "Escape") {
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

  async function save(after: Destination | null = null, merged = false) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setNotice(null);
    try {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const { base, draft } = current.current;
        if (!dirtyGroups(base, draft).length) {
          if (after) finishExit(after);
          else setNotice(merged ? "merged" : "saved");
          return;
        }

        groupTyping.current = false;
        const cutoff = editSerial.current;
        setPendingFrom(cutoff);
        const result = await saveHomeText({ ownerId, version: base.version, ...changedFields(base, draft) });
        if (!mounted.current) return;
        if (!("latest" in result)) {
          setNotice(result.status);
          return;
        }

        const typed = current.current.draft;
        if (result.status === "saved") {
          const next = carryTyping(draft, typed, result.latest);
          commit(result.latest, next);
          setSteps((history) => history.filter((step) => step.serial > cutoff));
          if (after && !dirtyGroups(result.latest, next).length) finishExit(after);
          else setNotice(merged ? "merged" : "saved");
          return;
        }

        const merge = mergeText(base, typed, result.latest);
        if (merge.conflicts.length) {
          setConflict({ latest: result.latest, fields: merge.conflicts });
          setChoices({});
          return;
        }
        commit(result.latest, merge.merged);
        setSteps(baselineUndo(result.latest, merge.merged));
        merged = true;
      }
      setNotice("failed");
    } catch {
      if (mounted.current) setNotice("failed");
    } finally {
      inFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  function resolve() {
    if (!conflict || conflict.fields.some((field) => !choices[field])) return;
    const { base, draft } = current.current;
    const { latest } = conflict;
    let { merged } = mergeText(base, draft, latest);
    for (const field of conflict.fields) {
      if (choices[field] === "latest") merged = withField(merged, field, fieldValue(latest, field));
    }
    commit(latest, merged);
    setSteps(baselineUndo(latest, merged));
    setConflict(null);
    void save(destination.current, true);
  }

  const fieldLabel = (field: EditField) => t(field === "start" ? "date" :
    field.endsWith("Accent") ? "accent" : field.endsWith("Note") ? "note" : "line");
  const noticeContent = notice && (
    <p className={styles.notice} role={["expired", "invalid", "failed"].includes(notice) ? "alert" : "status"}>
      {t(notice)} {notice === "expired" && <a href="/login" target="_blank" rel="noopener noreferrer">{t("login")}</a>}
    </p>
  );

  return createPortal(
    <div className={styles.layer} ref={layer}>
      {editing && !guest && groupNames.map((group) => (
        <button key={group} hidden type="button" className={styles.spot} data-edit-group={group}
          aria-label={t("editGroup", { group: t(`groups.${group}`) })}
          aria-haspopup="dialog" aria-expanded={selected === group}
          onClick={(event) => {
            lastPencil.current = event.currentTarget;
            groupTyping.current = false;
            setDateInput(null);
            select(group);
          }}>
          <span className={styles.pencil}><Pencil size={14} aria-hidden="true" /></span>
        </button>
      ))}
      {editing && !guest && selected && (
        <section ref={panel} key={selected} className={styles.panel} role="dialog" aria-labelledby="home-edit-title"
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
            <h2 id="home-edit-title">{t(`groups.${selected}`)}</h2>
            <Button type="button" variant="ghost" size="icon" onClick={closePanel} aria-label={story("close")}>
              <X aria-hidden="true" />
            </Button>
          </header>
          {editGroups[selected].fields.map((field) => (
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
          ) : <p className={styles.hint}>{t("copyHint")}</p>}
          {noticeContent && <div className={styles.mobileOnly}>{noticeContent}</div>}
          <Button type="button" variant="outline" className={styles.mobileOnly} disabled={!canUndo} onClick={undo}>
            <Undo2 aria-hidden="true" /> {t("undo")}
          </Button>
        </section>
      )}
      <div ref={dock} className={styles.dock} data-panel-open={Boolean(selected)} data-lenis-prevent>
        {!guest && noticeContent}
        {!editing ? (
          <Button ref={launch} className={styles.launch} onClick={() => {
            setEditing(true);
            requestAnimationFrame(() => previewButton.current?.focus({ preventScroll: true }));
          }}><Pencil aria-hidden="true" />{t("edit")}</Button>
        ) : guest ? (
          <div className={styles.toolbar} role="region" aria-label={t("preview")}>
            <span>{t("guestView")}</span>
            <Button ref={resumeButton} onClick={() => {
              setGuest(false);
              requestAnimationFrame(() => previewButton.current?.focus({ preventScroll: true }));
            }}>{t("resume")}</Button>
          </div>
        ) : (
          <div className={styles.toolbar} role="region" aria-label={t("edit")}>
            <span className={styles.count}>{t("dirty", { count: dirty.length })}</span>
            <Button type="button" size="icon" variant="ghost" disabled={!canUndo} onClick={undo} aria-label={t("undo")} title={t("undo")}>
              <Undo2 aria-hidden="true" />
            </Button>
            <Button ref={previewButton} type="button" variant="ghost" onClick={() => {
              select(null);
              setGuest(true);
              groupTyping.current = false;
              requestAnimationFrame(() => resumeButton.current?.focus({ preventScroll: true }));
            }} aria-label={t("preview")} title={t("preview")}>
              <Eye aria-hidden="true" /><span className={styles.previewLabel}>{t("preview")}</span>
            </Button>
            <Button type="button" disabled={!dirty.length || saving} onClick={() => void save()}>
              {saving ? story("savingChanges") : story("save")}
            </Button>
            <Button type="button" size="icon" variant="ghost" disabled={saving} aria-label={t("exit")} title={t("exit")}
              onClick={() => requestExit({ leave: () => requestAnimationFrame(() => launch.current?.focus({ preventScroll: true })) })}>
              <X aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      <Dialog open={Boolean(exit) && !conflict} onOpenChange={(open) => { if (!open && !saving) continueEditing(); }}>
        <DialogContent className={styles.modal} data-lenis-prevent showCloseButton={false}
          onEscapeKeyDown={(event) => { if (saving) event.preventDefault(); }}>
          <DialogTitle>{t("leaveTitle")}</DialogTitle>
          <DialogDescription>{t("leaveList")}</DialogDescription>
          <ul className={styles.list}>{dirty.map((group) => <li key={group}>{t(`groups.${group}`)}</li>)}</ul>
          {noticeContent}
          <DialogFooter>
            <Button variant="ghost" disabled={saving} onClick={() => { if (exit) finishExit(exit); }}>{t("discard")}</Button>
            <Button variant="outline" disabled={saving} onClick={continueEditing}>{t("resume")}</Button>
            <Button disabled={saving} onClick={() => void save(exit)}>{saving ? story("savingChanges") : t("saveExit")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(conflict)} onOpenChange={(open) => { if (!open) setConflict(null); }}>
        <DialogContent className={styles.modal} data-lenis-prevent showCloseButton={false}>
          <DialogTitle>{t("conflictTitle")}</DialogTitle>
          <DialogDescription>{t("conflictHint")}</DialogDescription>
          {conflict?.fields.map((field) => (
            <fieldset key={field} className={styles.choices}>
              <legend>{t(`groups.${groupNames.find((group) => editGroups[group].fields.some((item) => item === field))}`)} · {fieldLabel(field)}</legend>
              {(["mine", "latest"] as const).map((choice) => (
                <label key={choice}>
                  <input type="radio" name={`conflict-${field}`} checked={choices[field] === choice}
                    onChange={() => setChoices((previous) => ({ ...previous, [field]: choice }))} />
                  <span><strong>{t(choice)}</strong>
                    <span>{fieldValue(choice === "mine" ? text.draft : conflict.latest, field).trim() ||
                      (field === "start" ? story("counterEmpty") : story(field))}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConflict(null)}>{story("cancel")}</Button>
            <Button disabled={!conflict || conflict.fields.some((field) => !choices[field])} onClick={resolve}>{story("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>,
    document.body,
  );
}
