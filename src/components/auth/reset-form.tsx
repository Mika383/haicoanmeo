"use client";

import Link from "@/components/route-link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { requestPasswordReset, resetPassword } from "@/lib/auth/actions";
import {
  AuthFeedback,
  AuthField,
  idle,
  NewPasswordFields,
  OtpField,
  SubmitAuth,
} from "./shared";

export function ResetForm() {
  const t = useTranslations("auth");
  const [request, requestAction, sending] = useActionState(
    requestPasswordReset,
    idle,
  );
  const [reset, resetAction, resetting] = useActionState(resetPassword, idle);
  const email = request.email;

  return (
    <div className="grid gap-6">
      <form action={requestAction} className="grid gap-4">
        <AuthField
          id="reset-email"
          name="email"
          label={t("email")}
          type="email"
          autoComplete="username"
          maxLength={254}
          defaultValue={email}
        />
        <AuthFeedback state={request} />
        <SubmitAuth
          label={t(email ? "resendCode" : "sendCode")}
          pending={sending}
        />
      </form>

      {email && (
        <form action={resetAction} className="grid gap-4 border-t pt-6">
          <p role="status" className="text-sm text-muted-foreground">
            {t("resetSent", { email })}
          </p>
          <input type="hidden" name="email" value={email} />
          <OtpField id="reset-code" />
          <NewPasswordFields prefix="reset" />
          <AuthFeedback state={reset} />
          <SubmitAuth label={t("resetPassword")} pending={resetting} />
        </form>
      )}

      <Link
        className="w-fit text-sm text-primary underline underline-offset-4"
        href="/login"
      >
        {t("backToLogin")}
      </Link>
    </div>
  );
}
