"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import styles from "./route-status.module.css";

const showDelay = 150;
const minimumVisible = 300;
type LoadingPresentation = { label: string | null };
const LoadingContext = createContext<{
  begin: () => () => void;
  push: (href: string) => void;
  returnFocus: (target: HTMLElement, url: string) => void;
  present: (presentation: LoadingPresentation | null) => void;
} | null>(null);

export function isSameDocument(href: string) {
  const next = new URL(href, location.href);
  return (
    next.origin === location.origin &&
    next.pathname === location.pathname &&
    next.search === location.search
  );
}

function usePendingSource(
  pending: boolean,
  begin: (() => () => void) | undefined,
) {
  useLayoutEffect(() => {
    if (pending) return begin?.();
  }, [begin, pending]);
}

export function useScreenLoading(pending: boolean) {
  usePendingSource(pending, useContext(LoadingContext)?.begin);
}

export function useLoadingPresentation() {
  return useContext(LoadingContext)?.present;
}

export function useLoadingFocusReturn() {
  return useContext(LoadingContext)?.returnFocus;
}

export function useLoadingPush() {
  const loading = useContext(LoadingContext);
  const router = useRouter();
  return loading?.push ?? router.push;
}

export function LoadingProvider({ children }: { children: ReactNode }) {
  const label = useTranslations("routeStatus")("loading");
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [presentation, setPresentation] = useState<LoadingPresentation | null>(null);
  const [presentationEnded, setPresentationEnded] = useState(false);
  const presenting = useRef(false);
  const screen = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const deferredFocus = useRef<HTMLElement | null>(null);
  const tasks = useRef(new Set<symbol>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const startedAt = useRef(0);
  const visibleAt = useRef<number | null>(null);
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();

  const schedule = useCallback(() => {
    clearTimeout(timer.current);
    const now = performance.now();
    if (tasks.current.size) {
      if (visibleAt.current !== null) return;
      const show = () => {
        visibleAt.current = performance.now();
        setPresentationEnded(false);
        setAnnouncement(screen.current?.dataset.label ?? null);
      };
      const remaining = showDelay - (now - startedAt.current);
      if (remaining > 0) timer.current = setTimeout(show, remaining);
      else show();
    } else if (visibleAt.current !== null) {
      const remaining = minimumVisible - (now - visibleAt.current);
      // Let a route fallback register in the same commit as the source finishes.
      timer.current = setTimeout(() => {
        visibleAt.current = null;
        setAnnouncement(null);
      }, Math.max(0, remaining));
    }
  }, []);

  const begin = useCallback(() => {
    const task = Symbol();
    if (tasks.current.size === 0 && visibleAt.current === null) {
      let elapsed = 0;
      const element = screen.current;
      if (element && !element.hasAttribute("data-managed")) {
        // Continue the reveal started by the streamed fallback.
        const reveal = element.getAnimations().find(
          (animation) =>
            animation instanceof CSSTransition &&
            animation.transitionProperty === "opacity",
        );
        if (getComputedStyle(element).visibility === "visible") elapsed = showDelay;
        else if (typeof reveal?.currentTime === "number") elapsed = reveal.currentTime;
        element.setAttribute("data-managed", "");
      }
      startedAt.current = performance.now() - elapsed;
    }
    tasks.current.add(task);
    schedule();
    return () => {
      if (tasks.current.delete(task)) schedule();
    };
  }, [schedule]);

  const present = useCallback((next: LoadingPresentation | null) => {
    if (next !== null && !presenting.current) {
      // The destination has mounted. Consume the wait that led to this page.
      tasks.current.clear();
      clearTimeout(timer.current);
      visibleAt.current = null;
      setAnnouncement(null);
      setPresentationEnded(false);
    } else if (next === null && presenting.current) {
      setPresentationEnded(true);
    }
    presenting.current = next !== null;
    setPresentation(next);
  }, []);

  usePendingSource(navigating, begin);

  const push = useCallback(
    (href: string) => {
      if (isSameDocument(href)) router.push(href);
      else startNavigation(() => router.push(href));
    },
    [router],
  );
  const returnFocus = useCallback((target: HTMLElement, url: string) => {
    if (
      location.href !== url ||
      document.activeElement !== document.body ||
      !target.isConnected
    ) return;
    if (content.current?.inert) deferredFocus.current = target;
    else target.focus({ preventScroll: true });
  }, []);
  const controls = useMemo(
    () => ({ begin, push, returnFocus, present }),
    [begin, push, returnFocus, present],
  );

  useLayoutEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      tasks.current.clear();
      clearTimeout(timer.current);
      visibleAt.current = null;
      setAnnouncement(null);
    }
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pageshow", restore);
      clearTimeout(timer.current);
    };
  }, []);

  const visible = presentation === null && announcement !== null;
  const overlayLabel = presentation === null ? announcement : presentation.label;
  useLayoutEffect(() => {
    const page = content.current;
    if (!visible || !page) return;

    // Dialogs and menus portal outside the page content.
    const layers = Array.from(
      document.querySelectorAll<HTMLElement>(
        'body > [data-slot="dialog-content"]:not([inert]), body > [data-radix-popper-content-wrapper]:not([inert])',
      ),
    );
    const focused = document.activeElement;
    const previousFocus =
      (focused instanceof HTMLElement || focused instanceof SVGElement) &&
      (page.contains(focused) || layers.some((layer) => layer.contains(focused)))
        ? focused
        : null;
    const previousUrl = location.href;
    let focusMoved = false;
    function trackFocus(event: FocusEvent) {
      if (event.target !== document.body && event.target !== previousFocus) {
        focusMoved = true;
      }
    }
    document.addEventListener("focusin", trackFocus);

    page.inert = true;
    for (const layer of layers) layer.inert = true;
    return () => {
      page.inert = false;
      for (const layer of layers) layer.inert = false;
      const target = previousFocus?.isConnected
        ? previousFocus
        : deferredFocus.current;
      deferredFocus.current = null;

      // Let other code in the same commit place focus first.
      queueMicrotask(() => {
        document.removeEventListener("focusin", trackFocus);
        if (
          !focusMoved &&
          document.activeElement === document.body &&
          location.href === previousUrl &&
          page.isConnected &&
          !page.inert &&
          target?.isConnected &&
          !target.matches(":disabled")
        ) {
          target.focus({ preventScroll: true });
        }
      });
    };
  }, [visible]);

  return (
    <LoadingContext.Provider value={controls}>
      <div
        ref={screen}
        className={styles.overlay}
        data-visible={overlayLabel !== null}
        data-presentation={presentation === null ? undefined : ""}
        data-presentation-ended={presentationEnded && overlayLabel === null ? "" : undefined}
        data-label={label}
      >
        <div className={styles.loadingCopy}>
          <span aria-hidden="true" className={styles.spinner} />
          <span aria-hidden={overlayLabel !== null || undefined}>{overlayLabel ?? label}</span>
        </div>
      </div>
      <div ref={content} className={styles.content}>
        {children}
      </div>
      <span role="status" aria-live="polite" className="sr-only">
        {presentation === null ? announcement : null}
      </span>
    </LoadingContext.Provider>
  );
}

export function LoadingInline({
  children,
  announce = true,
}: {
  children: ReactNode;
  announce?: boolean;
}) {
  return (
    <span className={styles.inline} role={announce ? "status" : undefined}>
      <span
        aria-hidden="true"
        className={`${styles.spinner} ${styles.smallSpinner}`}
      />
      {children}
    </span>
  );
}

export function LoadingSubmit({
  disabled,
  ...props
}: ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  useScreenLoading(pending);
  return <Button {...props} type="submit" disabled={disabled || pending} />;
}
