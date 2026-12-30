"use client";

import { ChevronDownIcon, GlobeIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import {
  useLoadingFocusReturn,
  useScreenLoading,
} from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setLocale } from "@/i18n/actions";
import { defaultLocale, locales } from "@/i18n/config";
import styles from "./site-navbar.module.css";

const languageNames = { en: "English", vi: "Tiếng Việt" } as const;

export function LanguageMenu() {
  const locale = useLocale();
  const t = useTranslations("preferences");
  const trigger = useRef<HTMLButtonElement>(null);
  const selectionUrl = useRef<string | null>(null);
  const returnFocus = useLoadingFocusReturn();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  useScreenLoading(pending);
  const currentLanguage =
    locales.find((language) => language === locale) ?? defaultLocale;

  function changeLanguage(language: string) {
    if (pending || language === currentLanguage) return;
    selectionUrl.current = location.href;
    const form = new FormData();
    form.set("locale", language);
    startTransition(async () => {
      await setLocale(form);
    });
  }

  return (
    <DropdownMenu
      open={menuOpen}
      onOpenChange={(open) => {
        if (open && !pending) selectionUrl.current = null;
        if (!open || !pending) setMenuOpen(open);
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          ref={trigger}
          type="button"
          size="sm"
          variant="ghost"
          className={`h-9 aria-disabled:opacity-50 ${styles.languageTrigger}`}
          aria-busy={pending}
          aria-disabled={pending}
          aria-label={`${t("language")} · ${languageNames[currentLanguage]}`}
        >
          <GlobeIcon aria-hidden="true" />
          <span className={styles.languageLabel} lang={currentLanguage}>
            {languageNames[currentLanguage]}
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className={`size-3.5 ${styles.languageLabel}`}
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="glass-surface"
        onCloseAutoFocus={(event) => {
          const url = selectionUrl.current;
          selectionUrl.current = null;
          if (!url || !returnFocus) return;
          event.preventDefault();
          if (trigger.current) returnFocus(trigger.current, url);
        }}
      >
        <DropdownMenuRadioGroup
          aria-label={t("language")}
          value={currentLanguage}
          onValueChange={changeLanguage}
        >
          {locales.map((language) => (
            <DropdownMenuRadioItem
              key={language}
              value={language}
              lang={language}
              disabled={pending}
              className="min-h-10"
            >
              {languageNames[language]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
