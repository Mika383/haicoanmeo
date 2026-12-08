"use client";

import { LogOutIcon } from "lucide-react";
import Image from "next/image";
import Link from "@/components/route-link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LanguageMenu } from "@/components/language-menu";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import styles from "./site-navbar.module.css";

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
          className={styles.account}
          href={account.href}
          aria-current={pathname === account.href ? "page" : undefined}
        >
          {account.label}
        </Link>
        {signedIn && (
          <form action={signOut} data-site-sign-out="">
            <Button type="submit" size="sm" variant="ghost" className="h-9">
              <LogOutIcon aria-hidden="true" />
              {auth("signOut")}
            </Button>
          </form>
        )}
      </div>
    </header>
  );
}
