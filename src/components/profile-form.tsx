"use client";

import Link from "@/components/route-link";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveProfile } from "@/lib/profile/actions";
import {
  ageOnDate,
  profileGenders,
  type ProfileState,
  type ProfileValues,
} from "@/lib/profile/fields";

const initialState: ProfileState = { status: "idle" };

export function ProfileForm({
  initial,
  today,
}: {
  initial: ProfileValues;
  today: string;
}) {
  const t = useTranslations("profile");
  const push = useLoadingPush();
  const [state, action, saving] = useActionState(saveProfile, initialState);
  const [draft, setDraft] = useState(initial);
  const [saveConfirmation, setSaveConfirmation] = useState<ProfileState | null>(
    null,
  );
  const [leaving, setLeaving] = useState<string | HTMLFormElement | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const allowLeave = useRef(false);
  const saved = state.saved ?? initial;
  const values = draft.version === saved.version ? draft : saved;
  const dirty =
    values.name !== saved.name ||
    values.username !== saved.username ||
    values.dateOfBirth !== saved.dateOfBirth ||
    values.gender !== saved.gender;
  const age = ageOnDate(values.dateOfBirth, today);

  useEffect(() => {
    if (state.field)
      form.current
        ?.querySelector<HTMLElement>(`[name="${state.field}"]`)
        ?.focus();
  }, [state]);

  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      if (allowLeave.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    function interceptLink(event: MouseEvent) {
      if (
        allowLeave.current ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      )
        return;
      const anchor = event.target.closest<HTMLAnchorElement>("a[href]");
      if (
        !anchor ||
        anchor.hasAttribute("download") ||
        (anchor.target && anchor.target !== "_self")
      )
        return;
      const destination = new URL(anchor.href);
      if (
        destination.origin !== location.origin ||
        (destination.pathname === location.pathname &&
          destination.search === location.search)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving(destination.pathname + destination.search + destination.hash);
    }
    function interceptSignOut(event: SubmitEvent) {
      const target = event.target;
      if (
        allowLeave.current ||
        event.defaultPrevented ||
        !(target instanceof HTMLFormElement) ||
        !target.hasAttribute("data-site-sign-out")
      )
        return;
      event.preventDefault();
      setLeaving(target);
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", interceptLink, true);
    document.addEventListener("submit", interceptSignOut, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", interceptLink, true);
      document.removeEventListener("submit", interceptSignOut, true);
    };
  }, [dirty]);

  function setValue<K extends keyof ProfileValues>(
    key: K,
    value: ProfileValues[K],
  ) {
    setDraft({ ...values, [key]: value });
  }

  return (
    <>
      <form
        id="admin-profile"
        ref={form}
        action={action}
        className="grid gap-5"
      >
        <input type="hidden" name="version" value={values.version} />
        <fieldset disabled={saving} className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor="profile-name">{t("name")}</Label>
            <Input
              id="profile-name"
              name="name"
              autoComplete="name"
              required
              maxLength={100}
              value={values.name}
              aria-invalid={state.field === "name"}
              onChange={(event) => setValue("name", event.currentTarget.value)}
            />
            {state.field === "name" && (
              <p role="alert" className="text-sm text-destructive">
                {t("invalidName")}
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="profile-username">{t("username")}</Label>
            <Input
              id="profile-username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              required
              minLength={3}
              maxLength={254}
              value={values.username}
              aria-invalid={state.field === "username"}
              aria-describedby="profile-username-help"
              onChange={(event) =>
                setValue("username", event.currentTarget.value)
              }
            />
            <p
              id="profile-username-help"
              className={
                state.field === "username"
                  ? "text-sm text-destructive"
                  : "text-sm text-muted-foreground"
              }
            >
              {t(
                state.status === "conflict"
                  ? "identifierInUse"
                  : "usernameHint",
              )}
            </p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="profile-birth-date">{t("dateOfBirth")}</Label>
            <Input
              id="profile-birth-date"
              name="dateOfBirth"
              type="date"
              min="0001-01-01"
              max={today}
              value={values.dateOfBirth}
              aria-invalid={state.field === "dateOfBirth"}
              onChange={(event) =>
                setValue("dateOfBirth", event.currentTarget.value)
              }
            />
            {state.field === "dateOfBirth" && (
              <p role="alert" className="text-sm text-destructive">
                {t("invalidDate")}
              </p>
            )}
            {age !== null && (
              <p className="text-sm text-muted-foreground">
                {t("age", { age })}
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="profile-gender">{t("gender")}</Label>
            <select
              id="profile-gender"
              name="gender"
              value={values.gender}
              onChange={(event) => {
                const gender = profileGenders.find(
                  (item) => item === event.currentTarget.value,
                );
                setValue("gender", gender ?? "");
              }}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <option value="">{t("unspecified")}</option>
              {profileGenders.map((gender) => (
                <option key={gender} value={gender}>
                  {t(`genders.${gender}`)}
                </option>
              ))}
            </select>
          </div>
        </fieldset>
        {state.status === "changed" && !dirty && (
          <p role="status" className="text-sm">
            {t("saved")}
          </p>
        )}
        {state.status === "stale" && (
          <p role="alert" className="text-sm text-destructive">
            {t("stale")}
          </p>
        )}
        {state.status === "failed" && (
          <p role="alert" className="text-sm text-destructive">
            {t("failed")}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <Button
            type="button"
            disabled={!dirty || saving}
            onClick={() => {
              if (form.current?.reportValidity()) setSaveConfirmation(state);
            }}
          >
            {t("save")}
          </Button>
          <Link
            href="/manage/security"
            className="text-sm text-primary underline underline-offset-4"
          >
            {t("securityLink")}
          </Link>
        </div>
      </form>

      <Dialog
        open={saveConfirmation === state}
        onOpenChange={(open) => setSaveConfirmation(open ? state : null)}
      >
        <DialogContent showCloseButton={false}>
          <DialogTitle>{t("confirmSave")}</DialogTitle>
          <DialogDescription>{t("confirmSaveHint")}</DialogDescription>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={saving}>
                {t("cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" form="admin-profile" disabled={saving}>
              {saving ? <LoadingInline>{t("saving")}</LoadingInline> : t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={leaving !== null}
        onOpenChange={(open) => {
          if (!open) setLeaving(null);
        }}
      >
        <DialogContent showCloseButton={false}>
          <DialogTitle>{t("discardTitle")}</DialogTitle>
          <DialogDescription>{t("discardHint")}</DialogDescription>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("cancel")}
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (!leaving) return;
                allowLeave.current = true;
                setLeaving(null);
                if (typeof leaving === "string") push(leaving);
                else leaving.requestSubmit();
              }}
            >
              {t("discard")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
