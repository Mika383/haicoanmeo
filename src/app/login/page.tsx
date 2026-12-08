import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/auth/login-form";
import { AuthPanel } from "@/components/auth/panel";
import { getOwnerSession } from "@/lib/auth/server";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ google?: string; reset?: string }>;
}) {
  const session = await getOwnerSession();
  if (session)
    redirect(
      session.user.mustChangePassword === false
        ? "/manage/security"
        : "/first-login",
    );

  const [t, params] = await Promise.all([
    getTranslations("auth"),
    searchParams,
  ]);
  return (
    <AuthPanel title={t("signIn")}>
      {params.google === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {t("googleError")}
        </p>
      )}
      {params.reset === "success" && (
        <p role="status" className="text-sm">
          {t("resetSuccess")}
        </p>
      )}
      <LoginForm />
    </AuthPanel>
  );
}
