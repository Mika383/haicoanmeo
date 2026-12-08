import { getTranslations } from "next-intl/server";
import { AuthPanel } from "@/components/auth/panel";
import { ResetForm } from "@/components/auth/reset-form";

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth");
  return (
    <AuthPanel title={t("forgotTitle")} description={t("forgotDescription")}>
      <ResetForm />
    </AuthPanel>
  );
}
