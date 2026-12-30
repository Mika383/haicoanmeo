"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { LoadingInline, useLoadingPush } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import type { StoryFormState } from "@/lib/story/actions";

export const StoryEditorContext = createContext({
  markDirty: () => {},
  trackUpload: () => () => {},
});

export function StoryEditor({
  action,
  revision,
  children,
  archive = false,
}: {
  action: (previous: StoryFormState, form: FormData) => Promise<StoryFormState>;
  revision: number;
  children: ReactNode;
  archive?: boolean;
}) {
  const t = useTranslations("story");
  const push = useLoadingPush();
  const form = useRef<HTMLFormElement>(null);
  const cleanExit = useRef(false);
  const [state, send, pending] = useActionState(action, {
    status: "idle",
  } as StoryFormState);
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [leaving, setLeaving] = useState<string | HTMLFormElement | null>(null);
  const [activeUploads, setActiveUploads] = useState(0);

  function trackUpload() {
    setActiveUploads((count) => count + 1);
    return () => setActiveUploads((count) => count - 1);
  }

  function markDirty() {
    cleanExit.current = false;
    setDirty(true);
  }

  useEffect(() => {
    if (state.status === "saved") {
      cleanExit.current = true;
      toast.success(t("saved"));
      if (state.href) push(state.href);
    } else if (state.field) {
      const field = form.current?.elements.namedItem(state.field);
      if (field instanceof HTMLElement) field.focus();
    }
  }, [state, push, t]);

  useEffect(() => {
    if (!dirty && activeUploads === 0) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (cleanExit.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const follow = (event: MouseEvent) => {
      if (
        cleanExit.current ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (
        !link ||
        (link.target && link.target !== "_self") ||
        link.hasAttribute("download")
      )
        return;
      const next = new URL(link.href);
      if (
        next.origin !== location.origin ||
        (next.pathname === location.pathname && next.search === location.search)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving(`${next.pathname}${next.search}${next.hash}`);
    };
    const submitSignOut = (event: SubmitEvent) => {
      const target = event.target;
      if (
        cleanExit.current ||
        event.defaultPrevented ||
        !(target instanceof HTMLFormElement) ||
        !target.hasAttribute("data-site-sign-out")
      )
        return;
      event.preventDefault();
      setLeaving(target);
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", follow, true);
    document.addEventListener("submit", submitSignOut, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", follow, true);
      document.removeEventListener("submit", submitSignOut, true);
    };
  }, [dirty, activeUploads]);

  return (
    <StoryEditorContext.Provider value={{ markDirty, trackUpload }}>
      <form
        ref={form}
        className="grid gap-5"
        onChange={(event) => {
          if (
            !archive &&
            !(
              event.target instanceof HTMLInputElement &&
              event.target.type === "file"
            )
          ) {
            markDirty();
          }
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (activeUploads === 0 && !pending) setConfirm(true);
        }}
      >
        <input type="hidden" name="version" value={state.version ?? revision} />
        <fieldset className="grid min-w-0 gap-5" disabled={pending}>
          {children}
          {["failed", "invalid", "stale"].includes(state.status) && (
            <p role="alert" className="text-sm text-destructive">
              {t(
                state.field === "detailImages"
                  ? "personalPhotoNote"
                  : state.status,
              )}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              variant={archive ? "destructive" : "default"}
              className="h-11 px-4"
              disabled={activeUploads > 0 || pending}
            >
              {pending ? (
                <LoadingInline>{t("savingChanges")}</LoadingInline>
              ) : t(archive ? "archive" : "save")}
            </Button>
            {activeUploads > 0 && (
              <span role="status" className="text-sm text-muted-foreground">
                {t("waitForUploads")}
              </span>
            )}
          </div>
        </fieldset>
      </form>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogTitle>{t(archive ? "archiveConfirm" : "confirm")}</DialogTitle>
          <DialogDescription className={archive ? undefined : "sr-only"}>
            {t(archive ? "archiveNote" : "confirm")}
          </DialogDescription>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t("cancel")}</Button>
            </DialogClose>
            <Button
              variant={archive ? "destructive" : "default"}
              disabled={activeUploads > 0 || pending}
              onClick={() => {
                if (!form.current || pending || activeUploads > 0) return;
                const values = new FormData(form.current);
                setConfirm(false);
                startTransition(() => send(values));
              }}
            >
              {t(archive ? "archive" : "save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(leaving)}
        onOpenChange={(open) => {
          if (!open) setLeaving(null);
        }}
      >
        <DialogContent>
          <DialogTitle>{t("leave")}</DialogTitle>
          <DialogDescription>{t("leaveDescription")}</DialogDescription>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t("cancel")}</Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={() => {
                if (!leaving) return;
                cleanExit.current = true;
                setLeaving(null);
                if (typeof leaving === "string") push(leaving);
                else leaving.requestSubmit();
              }}
            >
              {t("leaveConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </StoryEditorContext.Provider>
  );
}
