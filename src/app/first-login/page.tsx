import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AuthPanel } from "@/components/auth/panel";
import { PasswordForm } from "@/components/auth/password-form";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { getOwnerSession } from "@/lib/auth/server";

export default async function FirstLoginPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/login");
  if (session.user.mustChangePassword === false) redirect("/manage/security");

  const t = await getTranslations("auth");
  return (
    <AuthPanel title={t("firstLogin")} description={t("firstLoginDescription")}>
      <PasswordForm />
      <form action={signOut}>
        <Button type="submit" variant="ghost">
          {t("signOut")}
        </Button>
      </form>
    </AuthPanel>
  );
}
