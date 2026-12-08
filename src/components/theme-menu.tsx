"use client";

import { SunMoonIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function ThemeMenu() {
  const preferences = useTranslations("preferences");
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" variant="ghost">
          <SunMoonIcon aria-hidden="true" />
          {preferences("theme")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="glass-surface">
        <DropdownMenuRadioGroup
          value={theme === "dark" ? "dark" : "light"}
          onValueChange={setTheme}
        >
          <DropdownMenuRadioItem value="light">
            {preferences("light")}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            {preferences("dark")}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
