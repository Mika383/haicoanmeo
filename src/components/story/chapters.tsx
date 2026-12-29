"use client";

import { UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { HomeCopySlot, ProfileCard, StoryPhoto } from "@/lib/story/fields";
import { AlbumImage, AlbumPhotoPreview } from "./album-image";

export type StoryHeading = (key: HomeCopySlot) => string;

export function Photo({
  photo,
  width,
  height,
  phase = "essential",
}: {
  photo?: StoryPhoto | null;
  width: number;
  height: number;
  phase?: "essential" | "background";
}) {
  return photo ? (
    <AlbumImage
      key={photo.url}
      phase={phase}
      src={photo.url}
      alt={photo.alt}
      width={width}
      height={height}
    />
  ) : (
    <span
      className="photo-placeholder"
      aria-hidden="true"
      data-album-essential={phase === "essential" ? "" : undefined}
    >
      <UserRound size={32} strokeWidth={1.15} />
    </span>
  );
}

function Balcony() {
  return (
    <div className="balcony" aria-hidden="true">
      <div className="balcony-window">
        <div className="balcony-pane balcony-pane-left" />
        <div className="balcony-pane balcony-pane-right" />
      </div>
      <div className="balcony-deck">
        <div className="balcony-rail" />
        <div className="balcony-sill" />
        {["rose", "daisy", "coffee", "matcha", "lilac"].map((prop) =>
          prop === "coffee" || prop === "matcha" ? (
            <div
              key={prop}
              className={`balcony-prop balcony-drink drink-${prop}`}
            >
              <div className="drink-glass">
                <i />
                <i />
                <i />
              </div>
            </div>
          ) : (
            <div key={prop} className={`balcony-prop mini-plant plant-${prop}`}>
              <div className="plant-stems">
                <i />
                <i />
                <i />
                <b />
                <b />
                <b />
              </div>
              <div className="plant-pot" />
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function welcomeWords(text: string) {
  return text.split(/(\s+)/u).map((part, index) =>
    /\S/u.test(part) ? (
      <span data-welcome-word="" key={index}>
        {part}
      </span>
    ) : (
      part
    ),
  );
}

export function OpeningChapter({
  heading,
  names,
  logo,
  motif,
  cover,
  coverPreview,
  navbar,
  preparation,
}: {
  heading: StoryHeading;
  names: ReactNode;
  logo: string;
  motif: string;
  cover?: StoryPhoto;
  coverPreview?: string;
  navbar: ReactNode;
  preparation: string | null;
}) {
  const t = useTranslations("story");
  const welcome = heading("welcome");
  const welcomeAccent = heading("welcomeAccent");
  return (
    <div className="opening" id="welcome">
      <div className="opening-stage">
        {navbar}
        <section className="hero chapter" aria-labelledby="welcome-title">
          <Balcony />
          <div className="hero-inner content-width">
            <div className="welcome-copy">
              <p className="eyebrow">
                <span className="welcome-eyebrow">{t("welcomeEyebrow")}</span>
              </p>
              <h1
                id="welcome-title"
                tabIndex={-1}
                aria-label={`${welcome} ${welcomeAccent}`}
              >
                <span className="welcome-title-rest" aria-hidden="true">
                  {welcome}
                  <br />
                  <em>{welcomeAccent}</em>
                </span>
                <span className="welcome-title-motion" aria-hidden="true">
                  {welcomeWords(welcome)}
                  <br />
                  <em>{welcomeWords(welcomeAccent)}</em>
                </span>
              </h1>
              <p className="hero-byline">{names}</p>
              <a className="button button-primary" href="#about-us">
                {t("openAlbum")} <span aria-hidden="true">↓</span>
              </a>
            </div>
            <figure className="cover-photo">
              <div className="cover-frame">
                <Photo photo={cover} width={500} height={750} />
                {coverPreview && <AlbumPhotoPreview src={coverPreview} />}
              </div>
              <span className="cover-flourish" aria-hidden="true">
                ✧
              </span>
              {cover?.alt && <figcaption>{cover.alt}</figcaption>}
            </figure>
          </div>
        </section>
        <div className="opening-blind">
          <AlbumImage
            phase="essential"
            data-album-mirror="logo"
            className="blind-logo"
            src={logo}
            alt="Hai Con Mèo"
            width={560}
            height={501}
          />
          <AlbumImage
            phase="essential"
            data-album-mirror="motif"
            src={motif}
            alt=""
            hidden
          />
          <div className="blind-slats" aria-hidden="true" />
          <div className="blind-control">
            <span className="blind-cord" aria-hidden="true" />
            <button className="button blind-pull" type="button">
              {t("pullBlind")} <span aria-hidden="true">↑</span>
            </button>
            <p className="blind-hint">{t("pressOrScroll")}</p>
            <span className="blind-preparation" aria-hidden="true">
              {preparation}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfileChapter({
  person,
  first,
  open,
  own,
  editing,
  background,
  preview,
}: {
  person: ProfileCard;
  first: boolean;
  open: () => void;
  own?: boolean;
  editing?: boolean;
  background?: boolean;
  preview?: string;
}) {
  const t = useTranslations("story");
  const id = first ? "han-title" : "hai-title";
  const photo = <Photo photo={person.portrait} width={800} height={1120} phase={background ? "background" : "essential"} />;
  const media = own ? <div className="profile-portrait-media" data-profile-portrait>
    {photo}{preview && <AlbumPhotoPreview src={preview} />}
  </div> : photo;
  const image = (
    <figure className={`portrait ${first ? "portrait-han" : "portrait-hai"}`}>
      <button
        className="profile-image-button"
        type="button"
        aria-haspopup="dialog"
        aria-label={`${t(editing ? "portrait" : "openProfile")} · ${person.name}`}
        onClick={open}
      >
        {first ? (
          <div className="portrait-film">
            {media}
          </div>
        ) : (
          media
        )}
      </button>
    </figure>
  );
  return (
    <section
      className={`letter-face profile chapter${first ? "" : " profile-hai"}`}
      id={first ? "introductions" : "hai"}
      aria-labelledby={id}
      data-own-profile={own ? "" : undefined}
      data-profile-editing={editing ? "" : undefined}
    >
      <div className="profile-sheet">
        <div className="profile-inner content-width">
          {first && image}
          <div className="profile-copy">
            <p className="eyebrow">{t(first ? "firstIntro" : "secondIntro")}</p>
            <h2 id={id}>
              {person.name}
              <span aria-hidden="true">.</span>
            </h2>
            <p data-profile-typing={first ? "" : undefined}>
              {first ? (
                <span data-typing-source>{person.intro}</span>
              ) : (
                person.intro
              )}
            </p>
          </div>
          {!first && image}
        </div>
      </div>
    </section>
  );
}

export function LetterChapter({
  heading,
  names,
  logo,
  one,
  two,
  onProfile,
  ownerSlot,
  profileEditing,
  portraitBackground,
  portraitPreview,
}: {
  heading: StoryHeading;
  names: ReactNode;
  logo: string;
  one: ProfileCard;
  two: ProfileCard;
  onProfile: (person: ProfileCard) => void;
  ownerSlot?: ProfileCard["slot"];
  profileEditing?: boolean;
  portraitBackground?: boolean;
  portraitPreview?: string;
}) {
  const t = useTranslations("story");
  return (
    <section
      className="about-us chapter"
      id="about-us"
      aria-labelledby="about-us-title"
    >
      <div className="letter-stage">
        <div className="letter-object">
          <div className="envelope-back" aria-hidden="true" />
          <div className="letter-sheet" aria-hidden="true">
            <p>{names}</p>
          </div>
          <div className="envelope-pocket" aria-hidden="true" />
          <div className="envelope-flap" aria-hidden="true">
            <div className="envelope-flap-face" />
          </div>
          <div className="envelope-seal" aria-hidden="true">
            <img src={logo} width={52} height={43} loading="lazy" alt="" onError={(event) => { event.currentTarget.style.visibility = "hidden"; }} />
          </div>
        </div>
        <p className="letter-hint" aria-hidden="true">
          {t("clickToUnseal")} <span>↓</span>
        </p>
        <div className="letter-pages">
          <div className="letter-paper-run">
            <div className="letter-face letter-cover">
              <p>{names}</p>
            </div>
            <div className="letter-joint">
              <div className="letter-face letter-title-panel">
                <div className="content-width">
                  <h2 id="about-us-title">
                    <span>{heading("about")}</span>
                    <em>{heading("aboutAccent")}</em>
                  </h2>
                </div>
              </div>
              <div className="letter-joint">
                <ProfileChapter
                  person={one}
                  first
                  own={ownerSlot === "FIRST"}
                  editing={profileEditing && ownerSlot === "FIRST"}
                  background={portraitBackground && ownerSlot === "FIRST"}
                  preview={ownerSlot === "FIRST" ? portraitPreview : undefined}
                  open={() => onProfile(one)}
                />
                <div className="letter-joint">
                  <ProfileChapter
                    person={two}
                    first={false}
                    own={ownerSlot === "SECOND"}
                    editing={profileEditing && ownerSlot === "SECOND"}
                    background={portraitBackground && ownerSlot === "SECOND"}
                    preview={ownerSlot === "SECOND" ? portraitPreview : undefined}
                    open={() => onProfile(two)}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
        <p className="letter-next-hint" aria-hidden="true" hidden>
          {t("nextFold")} <span>↓</span>
        </p>
      </div>
    </section>
  );
}

export function CounterChapter({
  heading,
  polaroids,
  previews,
  children,
}: {
  heading: StoryHeading;
  polaroids: (StoryPhoto | undefined)[];
  previews?: (string | undefined)[];
  children: ReactNode;
}) {
  const t = useTranslations("story");
  return (
    <div className="time-stage">
      <div className="clock-scene" aria-hidden="true" hidden>
        <div className="clock-room">
          <div className="clock-art">
            <div className="clock-orbit clock-orbit-outer" />
            <div className="clock-orbit clock-orbit-inner" />
            <div className="clock-shadow" />
            <div className="keepsake-clock">
              <div className="clock-crown" />
              <div className="clock-shell">
                <div className="clock-shell-paint" />
                <div className="clock-dial">
                  <div className="clock-dial-paint" />
                  <div className="clock-ticks" />
                  <span className="clock-number clock-twelve">12</span>
                  <span className="clock-number clock-three">3</span>
                  <span className="clock-number clock-six">6</span>
                  <span className="clock-number clock-nine">9</span>
                  <i className="clock-hand clock-hour" />
                  <i className="clock-hand clock-minute" />
                  <i className="clock-hand clock-second" />
                  <i className="clock-hub" />
                  <div className="clock-glass" />
                </div>
              </div>
            </div>
          </div>
          <p className="clock-hint">
            {t("rewind")} <span>↓</span>
          </p>
        </div>
      </div>
      <section
        className="counter chapter"
        id="counter"
        aria-labelledby="counter-title"
      >
        <div className="drift-layer" aria-hidden="true">
          {["♡", "✧", "♡", "✶", "✧", "♡", "✧"].map((mark, index) => (
            <span key={index}>{mark}</span>
          ))}
        </div>
        <div className="counter-inner content-width">
          <h2 id="counter-title">
            {heading("counter")}
            <br />
            <em>{heading("counterAccent")}</em>
          </h2>
          <div className="polaroids">
            {polaroids.map((photo, index) => (
              <figure className={`polaroid polaroid-${index + 1}`} key={index}>
                <div className="polaroid-image">
                  <Photo photo={photo} width={640} height={470} />
                  {previews?.[index] && <AlbumPhotoPreview src={previews[index]} />}
                </div>
                {photo?.alt && <figcaption>{photo.alt}</figcaption>}
              </figure>
            ))}
          </div>
          {children}
          <div className="counter-controls">
            <button className="button" type="button" data-motion-toggle>
              {t("pauseBackground")}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
