import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { GoogleLinkForm } from "@/components/auth/google-link-form";
import { PasswordForm } from "@/components/auth/password-form";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { requireOwner } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";

export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; google?: string }>;
}) {
  const session = await requireOwner();
  const [t, identifiers, params] = await Promise.all([
    getTranslations("auth"),
    getPrisma().loginIdentifier.findMany({
      where: { userId: session.user.id },
      select: { value: true, isGoogleEmail: true, isUsername: true },
    }),
    searchParams,
  ]);
  const username = identifiers.find((entry) => entry.isUsername)?.value;
  const google =
    identifiers.find((entry) => entry.isGoogleEmail)?.value ?? null;

  return (
    <main className="mx-auto grid max-w-lg gap-8 px-5 py-12 sm:py-16">
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("securityTitle")}
        </h1>
        {username && (
          <p className="text-sm text-muted-foreground">{username}</p>
        )}
        <Link
          href="/manage/profile"
          className="w-fit text-sm text-primary underline underline-offset-4"
        >
          {t("profileLink")}
        </Link>
      </header>

      <section
        className="grid gap-4 border-b pb-7"
        aria-labelledby="google-security"
      >
        <h2 id="google-security" className="text-lg font-medium">
          {t("googleTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {google
            ? t("googleLinkedAs", { email: google })
            : t("googleOptional")}
        </p>
        {params.google === "error" && (
          <p role="alert" className="text-sm text-destructive">
            {t("googleLinkError")}
          </p>
        )}
        {params.google === "linked" && google && (
          <p role="status" className="text-sm">
            {t("googleLinkSuccess")}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <GoogleLinkForm key={google ?? "unlinked"} email={google} />
          {params.welcome === "1" && !google && (
            <Link
              href="/"
              className="text-sm text-primary underline underline-offset-4"
            >
              {t("skipGoogle")}
            </Link>
          )}
        </div>
      </section>

      <section
        className="grid gap-4 border-b pb-7"
        aria-labelledby="password-security"
      >
        <h2 id="password-security" className="text-lg font-medium">
          {t("changePassword")}
        </h2>
        <PasswordForm />
      </section>

      <form action={signOut}>
        <Button type="submit" variant="outline">
          {t("signOut")}
        </Button>
      </form>
    </main>
  );
}
