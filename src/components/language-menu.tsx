import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { setLocale } from "@/i18n/actions";
import { locales } from "@/i18n/config";

const languageNames = { en: "English", vi: "Tiếng Việt" } as const;

export async function LanguageMenu() {
  const [locale, preferences] = await Promise.all([
    getLocale(),
    getTranslations("preferences"),
  ]);

  return (
    <form
      action={setLocale}
      aria-label={preferences("language")}
      className="flex gap-1"
    >
      {locales.map((language) => (
        <Button
          key={language}
          type="submit"
          name="locale"
          value={language}
          lang={language}
          aria-pressed={language === locale}
          size="sm"
          variant={language === locale ? "secondary" : "ghost"}
        >
          {languageNames[language]}
        </Button>
      ))}
    </form>
  );
}
