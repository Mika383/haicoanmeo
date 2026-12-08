"use client";

import { ChevronDownIcon, GlobeIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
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

const languageNames = { en: "English", vi: "Tiếng Việt" } as const;

export function LanguageMenu() {
  const locale = useLocale();
  const t = useTranslations("preferences");
  const [pending, startTransition] = useTransition();
  const currentLanguage =
    locales.find((language) => language === locale) ?? defaultLocale;

  function changeLanguage(language: string) {
    if (pending || language === currentLanguage) return;
    const form = new FormData();
    form.set("locale", language);
    startTransition(async () => {
      await setLocale(form);
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-9"
          aria-busy={pending}
        >
          <GlobeIcon aria-hidden="true" />
          <span className="sr-only">{t("language")} </span>
          <span lang={currentLanguage}>{languageNames[currentLanguage]}</span>
          <ChevronDownIcon aria-hidden="true" className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="glass-surface">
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
