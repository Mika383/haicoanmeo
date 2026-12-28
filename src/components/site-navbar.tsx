"use client";

import { CircleUserRoundIcon, LogInIcon, LogOutIcon } from "lucide-react";
import Image from "next/image";
import Link from "@/components/route-link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { LanguageMenu } from "@/components/language-menu";
import { LoadingSubmit, useLoadingPush } from "@/components/loading-screen";
import RouteLoading from "@/components/route-loading";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth/actions";
import styles from "./site-navbar.module.css";

export function SiteHeaderFallback() {
  const pathname = usePathname();
  return (
    <>
      {pathname !== "/" && (
        <div aria-hidden="true" className={`${styles.bar} ${styles.pageBar}`} />
      )}
      <RouteLoading />
    </>
  );
}

export function SiteNavbar({
  icon = "/brand/logo-icon.webp",
  wordmark = "/brand/logo-wordmark.webp",
  account,
  signedIn,
  inOpening,
}: {
  icon?: string;
  wordmark?: string;
  account: { href: string; label: string };
  signedIn: boolean;
  inOpening: boolean;
}) {
  const story = useTranslations("story");
  const site = useTranslations("site");
  const auth = useTranslations("auth");
  const pathname = usePathname();
  const push = useLoadingPush();
  const signOutForm = useRef<HTMLFormElement>(null);
  const signOutButton = useRef<HTMLButtonElement>(null);
  if (!inOpening && pathname === "/") return null;
  const BrandLink = inOpening ? "a" : Link;
  const galleryCurrent =
    pathname === "/gallery"
      ? "page"
      : pathname.startsWith("/gallery/")
        ? "location"
        : undefined;

  return (
    <header
      className={`glass-surface ${styles.bar} ${inOpening ? "site-bar" : styles.pageBar}`}
    >
      <BrandLink
        className={styles.brand}
        href={inOpening ? "#welcome" : "/"}
        aria-label={site("title")}
      >
        <Image
          src={icon}
          alt=""
          width={40}
          height={33}
          unoptimized
          loading="eager"
        />
        <Image
          className={styles.wordmark}
          src={wordmark}
          alt=""
          width={112}
          height={25}
          unoptimized
          loading="eager"
        />
      </BrandLink>
      <nav className={styles.gallery} aria-label={story("gallery")}>
        <Link href="/gallery" aria-current={galleryCurrent}>
          {story("gallery")}
        </Link>
      </nav>
      <div className={styles.menu}>
        <LanguageMenu />
        <Link
          className={`${styles.account} ${signedIn ? styles.desktopAccount : styles.guest}`}
          href={account.href}
          aria-current={pathname === account.href ? "page" : undefined}
          aria-label={account.label}
        >
          {!signedIn && (
            <LogInIcon className={styles.guestIcon} aria-hidden="true" />
          )}
          <span className={styles.accountLabel}>{account.label}</span>
        </Link>
        {signedIn && (
          <>
            <form
              ref={signOutForm}
              action={signOut}
              className={styles.desktopAccount}
              data-site-sign-out=""
            >
              <LoadingSubmit
                ref={signOutButton}
                size="sm"
                variant="ghost"
                className="h-9"
              >
                <LogOutIcon aria-hidden="true" />
                {auth("signOut")}
              </LoadingSubmit>
            </form>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={styles.accountMenu}
                  aria-label={site("accountMenu")}
                >
                  <CircleUserRoundIcon aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="glass-surface min-w-48">
                <DropdownMenuItem asChild className="min-h-11">
                  <Link
                    href={account.href}
                    aria-current={pathname === account.href ? "page" : undefined}
                    onNavigate={(event) => {
                      event.preventDefault();
                      push(account.href);
                    }}
                  >
                    {account.label}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="min-h-11"
                  variant="destructive"
                  onSelect={() => {
                    if (!signOutButton.current?.disabled)
                      signOutForm.current?.requestSubmit();
                  }}
                >
                  <LogOutIcon aria-hidden="true" />
                  {auth("signOut")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
    </header>
  );
}
