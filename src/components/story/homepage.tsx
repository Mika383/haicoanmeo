"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  Component,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { LoadingInline, useLoadingPresentation } from "@/components/loading-screen";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { localCalendarDate } from "@/lib/profile/fields";
import type { StoryApiResponse } from "@/lib/story/api";
import { profileCard, type OwnerProfile } from "@/lib/story/profile-values";
import {
  calendarDate,
  elapsedCalendar,
  editableHomeImages,
  homeCopySlots,
  homeImageValues,
  homePhoto,
  type HomeCopySlot,
  type HomeTextRevision,
  type HomeImageSlot,
  type MemoryDetail,
  type ProfileCard,
  type StoryPhoto,
  type TimelinePage,
} from "@/lib/story/fields";
import { AlbumRoom } from "./album-room";
import { AlbumImage, AlbumPhotoPreview } from "./album-image";
import { prepareAlbum } from "./album-preparation";
import { mountHomepageHouse } from "./house/home";
import "./house/home.css";
import {
  CounterChapter,
  LetterChapter,
  OpeningChapter,
} from "./chapters";
import { TimelineMemoryCard } from "./timeline-memory-card";
import { mountStoryMotion } from "./motion/runtime";
import type { HomeInlineEditor, HomeEditView } from "./home-inline-editor";
import type { HomeMemoryView } from "./home-memories";

type StoryMotion = ReturnType<typeof mountStoryMotion>;
type ChapterSnapshot = ReturnType<StoryMotion["capturePosition"]>;

class StoryLanguage extends Component<{
  locale: string;
  textLayout: string | undefined;
  welcomeLayout: string | undefined;
  memoryLayout: string | undefined;
  revealMemory: HomeMemoryView["reveal"];
  root: RefObject<HTMLDivElement | null>;
  motion: RefObject<StoryMotion | null>;
  children: ReactNode;
}> {
  private refreshTimer?: number;

  // Read the old geometry before React writes the new text.
  getSnapshotBeforeUpdate(previous: Readonly<StoryLanguage["props"]>) {
    const memoryChanged = previous.memoryLayout !== this.props.memoryLayout;
    const textChanged = previous.locale !== this.props.locale || previous.textLayout !== this.props.textLayout;
    if (!memoryChanged && !textChanged)
      return null;
    const position = this.props.motion.current?.capturePosition() ?? null;
    return {
      position,
      y: window.scrollY,
      textChanged,
      memories: memoryChanged ? this.props.motion.current?.captureMemoryView() : undefined,
      keepWelcome: position?.chapter === 0 &&
        previous.welcomeLayout !== this.props.welcomeLayout &&
        Boolean(this.props.root.current?.querySelector("#welcome-title[data-welcome-resting]")),
    };
  }

  componentDidUpdate(
    previous: Readonly<StoryLanguage["props"]>,
    _state: unknown,
    snapshot: { position: ChapterSnapshot | null; y: number; keepWelcome: boolean; textChanged: boolean;
      memories?: ReturnType<StoryMotion["captureMemoryView"]> } | null,
  ) {
    if (snapshot?.memories) this.props.motion.current?.updateMemories(snapshot.memories);
    if (this.props.revealMemory && previous.revealMemory !== this.props.revealMemory)
      this.props.motion.current?.revealMemory(this.props.revealMemory.id);
    if (!snapshot?.textChanged) return;
    window.clearTimeout(this.refreshTimer);
    if (previous.locale !== this.props.locale) {
      this.props.motion.current?.updateLanguage(snapshot.position, snapshot.keepWelcome, true);
    } else {
      this.refreshTimer = window.setTimeout(() => {
        const motion = this.props.motion.current;
        const stayed = Math.abs(window.scrollY - snapshot.y) < 2;
        motion?.updateLanguage(stayed ? snapshot.position : motion.capturePosition(), stayed && snapshot.keepWelcome);
      }, 350);
    }
  }

  componentWillUnmount() {
    window.clearTimeout(this.refreshTimer);
  }

  render() {
    return this.props.children;
  }
}

type Props = {
  start: string;
  today: string;
  photos: Partial<Record<HomeImageSlot, StoryPhoto>>;
  copy: Partial<Record<HomeCopySlot, string>>;
  people: ProfileCard[];
  timeline: TimelinePage;
  navbar: ReactNode;
  memoryDetails?: MemoryDetail[];
  liveDate?: boolean;
  editorOwner?: Pick<HomeTextRevision, "version" | "counterPublic"> & {
    id: string;
    profile: OwnerProfile;
  };
};

export function StoryHomepage({
  start: savedStart,
  today,
  photos: savedPhotos,
  copy: savedCopy,
  people: ownerPeople,
  timeline,
  navbar,
  memoryDetails,
  liveDate = true,
  editorOwner,
}: Props) {
  const t = useTranslations("story");
  const editLabel = useTranslations("homeEdit");
  const locale = useLocale();
  const root = useRef<HTMLDivElement>(null);
  const motion = useRef<StoryMotion>(null);
  const currentMemory = useCallback(() => motion.current?.captureMemoryView().id, []);
  const assets = useRef<ReturnType<typeof prepareAlbum>>(null);
  const presentLoading = useLoadingPresentation();
  const focus = useRef<HTMLElement | null>(null);
  const detailRequest = useRef<AbortController | null>(null);
  const [displayDate, setDisplayDate] = useState(today);
  const [page, setPage] = useState(timeline);
  const [cursor, setCursor] = useState<string | null>(null);
  const [back, setBack] = useState<(string | null)[]>([]);
  const [loadingPage, setLoadingPage] = useState<"back" | "next" | null>(null);
  const [pageError, setPageError] = useState(false);
  const [openedPerson, setPerson] = useState<ProfileCard["slot"] | null>(null);
  const [memory, setMemory] = useState<MemoryDetail | null>(null);
  const [memoryTitle, setMemoryTitle] = useState<string | null>(null);
  const [detailError, setDetailError] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [preparation, setPreparation] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [albumReady, setAlbumReady] = useState(false);
  const [firstPortrait] = useState(editorOwner?.profile.revision.portraitId);
  const [Editor, setEditor] = useState<typeof HomeInlineEditor>();
  const [editView, setEditView] = useState<HomeEditView | null>(null);
  const [ownerMemoryView, setMemoryView] = useState<HomeMemoryView | null>(null);
  const memoryClick = useRef<(id: string, title: string, button: HTMLButtonElement) => void>(null);
  const onMemoryClick = useCallback((id: string, title: string, button: HTMLButtonElement) => {
    memoryClick.current?.(id, title, button);
  }, []);
  const editorOwnerId = editorOwner?.id;
  const memoryView = editorOwnerId && ownerMemoryView?.ownerId === editorOwnerId ? ownerMemoryView : null;
  const memoryItems = memoryView?.items ?? page.items;
  const memoryLayout = editorOwnerId ? memoryItems.map((item) => item.id).join("|") : undefined;
  const memorySources = memoryView?.items.map((item) => item.cover?.url ?? "").join("|");
  const memoryPage = memoryView?.page ?? back.length;
  const hasMoreMemories = memoryView?.more ?? Boolean(page.nextCursor);
  const showEdit = useCallback((next: HomeEditView) => setEditView((previous) => {
    // The editor owns private form changes. While it is open, only the name,
    // introduction and portrait affect the scene behind it.
    if (previous?.profileEditing && next.profileEditing && previous.ownerId === next.ownerId &&
      previous.counterPublic === next.counterPublic && previous.text.copy === next.text.copy &&
      previous.text.start === next.text.start && previous.text.images === next.text.images &&
      previous.text.profile?.displayName === next.text.profile?.displayName &&
      previous.text.profile?.intro === next.text.profile?.intro &&
      previous.text.profile?.portraitId === next.text.profile?.portraitId &&
      previous.previews?.portrait === next.previews?.portrait &&
      editableHomeImages.every((slot) => previous.previews?.[slot] === next.previews?.[slot])) return previous;
    return next;
  }), []);
  const view = editView?.ownerId === editorOwner?.id ? editView : null;
  const photos = { ...savedPhotos };
  if (view?.text.images) {
    for (const slot of editableHomeImages) {
      const image = view.text.images[slot];
      if (image !== undefined) photos[slot] = image ? homePhoto(slot, image) : undefined;
    }
  }
  const preview = view?.previews;
  const ownProfile = view?.text.profile ?? editorOwner?.profile.revision;
  const photoSources = editorOwnerId ? [...editableHomeImages.map((slot) => photos[slot]?.url ?? ""), ownProfile?.portraitId].join("|") : "";
  const copy = view?.text.copy ?? savedCopy;
  const start = view?.guest && !view.counterPublic ? "" : view?.text.start ?? savedStart;
  const ownerAccount = editorOwner?.profile.account;
  const people = ownerAccount && ownProfile
    ? ownerPeople.map((person) => person.slot === ownerAccount.slot ? profileCard(ownerAccount, ownProfile, !view?.guest) : person)
    : ownerPeople;
  const person = openedPerson ? people.find((profile) => profile.slot === openedPerson) : null;

  const heading = (key: HomeCopySlot) => (view ? copy[key]?.trim() : copy[key]) || t(key);
  const textLayout = editorOwner
    ? JSON.stringify([start, ...people.flatMap(({ name, intro }) => [name, intro]), ...homeCopySlots.map(heading), ...editableHomeImages
      .filter((slot) => slot !== "ending").map((slot) => photos[slot]?.alt ?? "")])
    : undefined;
  const welcomeLayout = editorOwner ? JSON.stringify([heading("welcome"), heading("welcomeAccent")]) : undefined;
  const one: ProfileCard = people.find(
    (profile) => profile.slot === "FIRST",
  ) ?? {
    slot: "FIRST",
    name: t("ownerOne"),
    intro: "",
    portrait: null,
    details: {},
    photos: [],
  };
  const two: ProfileCard = people.find(
    (profile) => profile.slot === "SECOND",
  ) ?? {
    slot: "SECOND",
    name: t("ownerTwo"),
    intro: "",
    portrait: null,
    details: {},
    photos: [],
  };
  const names = (
    <>
      {one.name} <span aria-hidden="true">♡</span> {two.name}
    </>
  );
  const logos = {
    icon: photos.logoIcon?.url ?? "/brand/logo-icon.webp",
    full: photos.logoFull?.url ?? "/brand/logo-full.webp",
  };
  const style = {
    "--story-motif-source": `url("${photos.motif?.url ?? "/story/story-icons.webp"}")`,
  } as CSSProperties;
  const formatted = useMemo(() => new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }), [locale]);
  const count = start ? elapsedCalendar(start, displayDate) : null;
  const chapters = [
    ["welcome", t("openAlbum")],
    ["about-us", t("aboutLink")],
    ["introductions", one.name],
    ["hai", two.name],
    ["counter", t("relationshipDate")],
    ["timeline", t("memories")],
    ["ending", t("endingLink")],
    ["thanks", t("thanksLink")],
  ];
  const scrollLabel = t("scrollMemories");
  const swipeLabel = t("swipeMemories");
  const playLabel = t("playBackground");
  const pauseLabel = t("pauseBackground");

  useLayoutEffect(() => {
    if (!root.current) return;
    const element = root.current;
    const house = mountHomepageHouse(element);
    presentLoading?.({ label: null });
    const preparation = prepareAlbum(element, (progress) => {
      setPreparation(progress?.curtain ? progress.percent : null);
      if (progress) {
        presentLoading?.({
          label: progress.curtain ? null : element.dataset.albumLabel ?? null,
        });
      } else {
        presentLoading?.(null);
      }
    }, () => {
      motion.current?.finishStartup();
      setAnnouncement(element.dataset.albumReady ?? null);
      setAlbumReady(true);
    }, [() => house.ready("letter"), () => house.ready("clock")]);
    assets.current = preparation;
    queueMicrotask(() => {
      if (assets.current === preparation) setAnnouncement(element.dataset.albumLabel ?? null);
    });
    element.removeAttribute("data-motion-pending");
    const mounted = mountStoryMotion(element, house);
    motion.current = mounted;
    return () => {
      preparation.destroy();
      assets.current = null;
      presentLoading?.(null);
      mounted.destroy();
      house.dispose();
      motion.current = null;
      detailRequest.current?.abort();
    };
  }, [presentLoading]);

  useEffect(() => {
    if (!editorOwnerId || !albumReady) return;
    let cancelled = false;
    void import("./home-inline-editor").then(({ HomeInlineEditor }) => {
      if (!cancelled) setEditor(() => HomeInlineEditor);
    }).catch(() => {
      console.error("Could not load the homepage editor");
    });
    return () => { cancelled = true; };
  }, [editorOwnerId, albumReady]);

  useEffect(() => {
    if (!liveDate) return;
    const ticker = window.setInterval(
      () => setDisplayDate(localCalendarDate()),
      60_000,
    );
    return () => window.clearInterval(ticker);
  }, [liveDate]);

  useEffect(() => {
    motion.current?.updateMemories();
    assets.current?.loadBackground();
  }, [page]);

  useLayoutEffect(() => {
    if (memorySources !== undefined) assets.current?.loadBackground();
  }, [memoryLayout, memorySources]);

  useLayoutEffect(() => {
    if (albumReady && editorOwnerId) assets.current?.loadEditedPhotos();
  }, [albumReady, editorOwnerId, photoSources]);

  async function movePage(direction: "back" | "next") {
    if (memoryView) {
      memoryView.move(direction);
      return;
    }
    if (
      loadingPage ||
      (direction === "next" && !page.nextCursor) ||
      (direction === "back" && !back.length)
    )
      return;
    const target =
      direction === "next" ? page.nextCursor : (back.at(-1) ?? null);
    setLoadingPage(direction);
    setPageError(false);
    try {
      const response = await fetch(
        `/api/v1/story/memories${target ? `?cursor=${encodeURIComponent(target)}` : ""}`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error("Memory list unavailable");
      const { data: result }: StoryApiResponse<TimelinePage> =
        await response.json();
      if (!result) throw new Error("Memory list unavailable");
      setBack(direction === "next" ? [...back, cursor] : back.slice(0, -1));
      setCursor(target);
      setPage(result);
    } catch {
      setPageError(true);
    } finally {
      setLoadingPage(null);
    }
  }

  async function openMemory(id: string, title: string, button: HTMLElement) {
    detailRequest.current?.abort();
    const request = new AbortController();
    detailRequest.current = request;
    focus.current = button;
    setMemory(null);
    setPhotoIndex(0);
    setDetailError(false);
    setMemoryTitle(title);
    const projected = memoryView?.detail(id) ?? memoryDetails?.find(item => item.id === id);
    if (projected) {
      setMemory(projected);
      return;
    }
    try {
      const response = await fetch(`/api/v1/story/memories/${id}`, {
        signal: request.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Memory unavailable");
      const { data }: StoryApiResponse<MemoryDetail> = await response.json();
      if (!data) throw new Error("Memory unavailable");
      if (!request.signal.aborted) setMemory(data);
    } catch {
      if (!request.signal.aborted) setDetailError(true);
    }
  }

  useLayoutEffect(() => {
    memoryClick.current = (id, title, button) => {
      if (memoryView?.editing) memoryView.edit(id, button);
      else void openMemory(id, title, button);
    };
  });

  function restoreFocus(event: Event) {
    if (focus.current?.isConnected) {
      event.preventDefault();
      focus.current.focus({ preventScroll: true });
    }
  }

  function profileValue(field: string, value: string) {
    if (field === "dateOfBirth") return formatted.format(calendarDate(value));
    if (field === "gender")
      return t(
        value === "FEMALE" ? "female" : value === "MALE" ? "male" : "other",
      );
    if (field === "zodiac") return t(value);
    return value;
  }

  const content = (
    <div
      className="story-app"
      ref={root}
      style={style}
      data-motion-pending
      data-album-label={t("albumPreparing")}
      data-album-ready={t("albumReady")}
      data-scroll-label={scrollLabel}
      data-swipe-label={swipeLabel}
      data-play-label={playLabel}
      data-pause-label={pauseLabel}
    >
      <noscript dangerouslySetInnerHTML={{
        __html: `<style>
          .story-app[data-motion-pending] .opening-blind,
          .story-app img[data-album-src] { display: none !important; }
          .story-app img[data-album-essential] { opacity: 1; }
          .story-app { --story-motif: var(--story-motif-source); --album-motif-visibility: 1; }
        </style>`,
      }} />
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
      <aside className="story-index" aria-label={t("index")}>
        <div
          className="story-scrollbar"
          role="scrollbar"
          tabIndex={0}
          aria-label={t("index")}
          aria-controls="story-main"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          aria-orientation="vertical"
        >
          <div className="story-scrollbar-track" aria-hidden="true" />
          <div className="story-scrollbar-thumb" aria-hidden="true" />
        </div>
        <nav className="story-index-chapters" aria-label={t("index")}>
          <ol className="story-index-list">
            {chapters.map(([id, title], index) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={index === 0 ? "location" : undefined}
                >
                  {title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </aside>
      <div className="house-host" aria-hidden="true" data-dusk-stage>
        <div className="house-poster" />
        <div className="house-seam-leaves" />
        <div data-dusk-surface />
        <div data-dusk-veil />
        <div data-dusk-glyphs />
        <div data-dusk-fallback-stars><b /></div>
      </div>
      <main id="story-main">
        <OpeningChapter
          heading={heading}
          names={names}
          logo={logos.full}
          motif={photos.motif?.url ?? "/story/story-icons.webp"}
          cover={photos.cover}
          coverPreview={preview?.cover}
          navbar={navbar}
          preparation={preparation === null ? null : t("albumPreparationProgress", { percent: preparation })}
        />
        <LetterChapter
          heading={heading}
          names={names}
          logo={logos.icon}
          one={one}
          two={two}
          ownerSlot={ownerAccount?.slot}
          profileEditing={view?.profileEditing}
          portraitBackground={ownProfile?.portraitId !== firstPortrait}
          portraitPreview={preview?.portrait}
          onProfile={(profile) => {
            if (view?.profileEditing && profile.slot === ownerAccount?.slot) {
              document.querySelector<HTMLButtonElement>('[data-edit-group="portrait"]:not([hidden])')?.click();
              return;
            }
            focus.current =
              document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
            setPerson(profile.slot);
          }}
        />
        <CounterChapter
          heading={heading}
          polaroids={[photos.polaroid1, photos.polaroid2, photos.polaroid3]}
          previews={preview && [preview.polaroid1, preview.polaroid2, preview.polaroid3]}
        >
          {(count || editorOwner) && (
            <dl className="counter-values" hidden={!count} style={!count ? { display: "none" } : undefined}>
              {(["years", "months", "days"] as const).map((unit) => (
                <div key={unit}>
                  <dt>{t(unit)}</dt>
                  <dd>{count?.[unit]}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="date-note">
            {count ? (
              <>
                {t("since")}{" "}
                <time dateTime={start}>
                  {formatted.format(calendarDate(start))}
                </time>
              </>
            ) : t("counterEmpty")}
          </p>
        </CounterChapter>
        <section
          className="book"
          id="timeline"
          aria-labelledby="timeline-title"
        >
          <div className="book-stage">
            <AlbumRoom
              logo={logos.icon}
              openHint={t("scrollToOpen")}
            />
            <div className="book-paper">
              <div className="album-page-surface" aria-hidden="true" />
              <div className="timeline-page">
                <div className="timeline-heading content-width">
                  <p className="eyebrow">{t("timelineEyebrow")}</p>
                  <h2 id="timeline-title">
                    {heading("timeline")} <em>{heading("timelineAccent")}</em>
                  </h2>
                  {editorOwnerId ? (
                    <p className="timeline-hint">
                      <span data-scroll-hint>{swipeLabel}</span>
                      {memoryView?.editing && (
                        <button type="button" className="button" data-add-memory onClick={memoryView.add}>
                          <span aria-hidden="true">+</span> {t("newMemory")}
                        </button>
                      )}
                    </p>
                  ) : (
                    <p className="timeline-hint" data-scroll-hint>{swipeLabel}</p>
                  )}
                  {memoryItems.length === 0 && (
                    <p className="memory-empty" style={memoryView?.editing ? { visibility: "hidden" } : undefined}>{t("noMemories")}</p>
                  )}
                </div>
                <div className="timeline-viewport" aria-label={t("memories")}>
                  <div className="timeline-track">
                    <canvas
                      className="ribbon"
                      aria-hidden="true"
                      hidden={!memoryItems.length}
                    />
                    <ol data-memories>
                      {memoryItems.map((entry, index) => (
                        <TimelineMemoryCard key={entry.id} id={entry.id} index={index}
                          title={entry.title || (memoryView?.editing ? editLabel("unnamedMemory") : "")}
                          date={entry.date} summary={entry.summary} coverUrl={entry.cover?.url} coverAlt={entry.cover?.alt}
                          preview={memoryView?.items[index]?.preview}
                          draftLabel={memoryView?.editing && memoryView.items[index]?.draft ? t("draft") : undefined}
                          formatter={formatted} owner={Boolean(editorOwnerId)} editing={Boolean(memoryView?.editing)}
                          onOpen={onMemoryClick} />
                      ))}
                    </ol>
                  </div>
                </div>
                <div className="timeline-controls content-width">
                  <div className="progress-group">
                    <span data-current>{memoryItems.length ? "01" : "00"}</span>
                    <div className="timeline-progress" aria-hidden="true">
                      <span />
                    </div>
                    <span>{String(memoryItems.length).padStart(2, "0")}</span>
                  </div>
                  <div className="timeline-buttons">
                    <button
                      type="button"
                      className="arrow-button"
                      data-previous
                      aria-label={t("previous")}
                      disabled
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      className="arrow-button"
                      data-next
                      aria-label={t("next")}
                      disabled={memoryItems.length < 2}
                    >
                      →
                    </button>
                    <a className="button turn-button" href="#ending" data-turn>
                      {t("turnPage")} <span aria-hidden="true">↗</span>
                    </a>
                  </div>
                  <div className="story-pagination">
                    {memoryPage > 0 && (
                      <button
                        type="button"
                        className="button"
                        disabled={loadingPage !== null || memoryView?.loading}
                        onClick={() => void movePage("back")}
                      >
                        {loadingPage === "back" ? (
                          <LoadingInline>{t("loading")}</LoadingInline>
                        ) : t("previous")}
                      </button>
                    )}
                    {hasMoreMemories && (
                      <button
                        type="button"
                        className="button"
                        disabled={loadingPage !== null || memoryView?.loading}
                        onClick={() => void movePage("next")}
                      >
                        {loadingPage === "next" ? (
                          <LoadingInline>{t("loading")}</LoadingInline>
                        ) : t("more")}
                      </button>
                    )}
                    {(pageError || memoryView?.error) && <span role="alert">{t("loadFailed")}</span>}
                    {memoryView?.error && <button type="button" className="button"
                      disabled={memoryView.loading} onClick={memoryView.retry}>{editLabel("reloadMemories")}</button>}
                  </div>
                </div>
              </div>
            </div>
            <section
              className="ending chapter"
              id="ending"
              aria-labelledby="ending-title"
            >
              {photos.ending && (
                <AlbumImage key={photos.ending.id} phase="background" className="ending-photo" src={photos.ending.url} alt="" />
              )}
              {preview?.ending && <AlbumPhotoPreview src={preview.ending} className="ending-photo" />}
              <div className="ending-copy">
                <h2 id="ending-title">
                  {heading("ending")}
                  <br />
                  <em>{heading("endingAccent")}</em>
                </h2>
                <p>{heading("endingNote")}</p>
                <p>{names}</p>
              </div>
            </section>
          </div>
        </section>
        <section
          className="thanks chapter"
          id="thanks"
          aria-labelledby="thanks-title"
        >
          <img src={logos.icon} width={96} height={80} loading="lazy" alt="" onError={(event) => { event.currentTarget.style.visibility = "hidden"; }} />
          <h2 id="thanks-title">
            {heading("thanks")}
            <br />
            <em>{heading("thanksAccent")}</em>
          </h2>
          <p>{heading("thanksNote")}</p>
          <a className="button" href="#welcome">
            {t("home")} <span aria-hidden="true">↑</span>
          </a>
        </section>
      </main>
      <Dialog
        open={Boolean(person)}
        onOpenChange={(open) => {
          if (!open) setPerson(null);
        }}
      >
        <DialogContent
          className="max-h-[90dvh] overflow-auto sm:max-w-2xl"
          onCloseAutoFocus={restoreFocus}
        >
          <DialogTitle>{person?.name ?? t("profile")}</DialogTitle>
          <DialogDescription className={person?.intro ? undefined : "sr-only"}>
            {person?.intro || t("openProfile")}
          </DialogDescription>
          {person && (
            <>
              {Object.keys(person.details).length ? (
                <dl className="grid gap-3 sm:grid-cols-2">
                  {Object.entries(person.details).map(([field, value]) => (
                    <div key={field}>
                      <dt className="text-xs text-muted-foreground">
                        {t(field)}
                      </dt>
                      <dd className="break-words">
                        {profileValue(field, value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                person.photos.length === 0 && (
                  <p className="text-muted-foreground">{t("privateProfile")}</p>
                )
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {person.photos.map((photo) => (
                  <img
                    key={photo.id}
                    src={photo.url}
                    alt={photo.alt}
                    onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}
                    className="max-h-[45dvh] w-full rounded-lg object-contain"
                  />
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={memoryTitle !== null}
        onOpenChange={(open) => {
          if (!open) {
            detailRequest.current?.abort();
            setMemoryTitle(null);
          }
        }}
      >
        <DialogContent
          className="max-h-[90dvh] overflow-auto sm:max-w-3xl"
          onCloseAutoFocus={restoreFocus}
        >
          <DialogTitle>{memory?.title ?? memoryTitle}</DialogTitle>
          <DialogDescription
            className={memory?.summary ? undefined : "sr-only"}
          >
            {memory?.summary || t("memories")}
          </DialogDescription>
          {memory ? (
            <div className="grid gap-3">
              <p className="text-muted-foreground">
                <time dateTime={memory.date}>
                  {formatted.format(calendarDate(memory.date))}
                </time>
                {memory.location && <> · {memory.location}</>}
              </p>
              {memory.photos[photoIndex] && (
                <img
                  key={memory.photos[photoIndex].id}
                  src={memory.photos[photoIndex].url}
                  alt={memory.photos[photoIndex].alt}
                  onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}
                  className="max-h-[45dvh] w-full rounded-lg bg-muted object-contain"
                />
              )}
              {memory.photos.length > 1 && (
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    className="rounded border px-3 py-1"
                    onClick={() => setPhotoIndex(photoIndex - 1)}
                    disabled={photoIndex === 0}
                  >
                    {t("previous")}
                  </button>
                  <span aria-live="polite">
                    {photoIndex + 1} / {memory.photos.length}
                  </span>
                  <button
                    type="button"
                    className="rounded border px-3 py-1"
                    onClick={() => setPhotoIndex(photoIndex + 1)}
                    disabled={photoIndex === memory.photos.length - 1}
                  >
                    {t("next")}
                  </button>
                </div>
              )}
              <p className="whitespace-pre-wrap">{memory.body}</p>
            </div>
          ) : detailError ? (
            <p role="alert">{t("loadDetailFailed")}</p>
          ) : (
            <LoadingInline>{t("loading")}</LoadingInline>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );

  return (
    <StoryLanguage locale={locale} motion={motion} root={root} textLayout={textLayout} welcomeLayout={welcomeLayout}
      memoryLayout={memoryLayout} revealMemory={memoryView?.reveal ?? null}>
      {content}
      {Editor && editorOwner && albumReady && (
        <Editor
          key={editorOwner.id}
          ownerId={editorOwner.id}
          initial={{ version: editorOwner.version, counterPublic: editorOwner.counterPublic, copy: savedCopy, start: savedStart,
            images: homeImageValues(savedPhotos), profile: editorOwner.profile.revision }}
          account={editorOwner.profile.account}
          today={displayDate}
          root={root}
          onView={showEdit}
          onMemoryView={setMemoryView}
          publicPage={back.length}
          currentMemory={currentMemory}
        />
      )}
    </StoryLanguage>
  );
}
