import Link from "@/components/route-link";
import { getTranslations } from "next-intl/server";
import { GoogleLinkForm } from "@/components/auth/google-link-form";
import { PasswordForm } from "@/components/auth/password-form";
import {
  StoryManageSection,
  StoryManageShell,
} from "@/components/story/manage-shell";
import { LoadingSubmit } from "@/components/loading-screen";
import { signOut } from "@/lib/auth/actions";
import { requireOwner } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";

export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; google?: string }>;
}) {
  const session = await requireOwner();
  const [t, story, identifiers, params] = await Promise.all([
    getTranslations("auth"),
    getTranslations("story"),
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
    <StoryManageShell
      section="security"
      title={t("securityTitle")}
      description={username}
    >
      <StoryManageSection
        title={t("googleTitle")}
        description={
          google ? t("googleLinkedAs", { email: google }) : t("googleOptional")
        }
      >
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
        <div className="grid max-w-md gap-4 justify-items-start">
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
      </StoryManageSection>

      <StoryManageSection title={t("changePassword")}>
        <div className="max-w-md">
          <PasswordForm />
        </div>
      </StoryManageSection>

      <StoryManageSection title={story("sessionSettings")}>
        <form action={signOut}>
          <LoadingSubmit variant="outline" className="h-11 px-4">
            {t("signOut")}
          </LoadingSubmit>
        </form>
      </StoryManageSection>
    </StoryManageShell>
  );
}
