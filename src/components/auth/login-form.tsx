"use client";

import Link from "@/components/route-link";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { LoadingSubmit } from "@/components/loading-screen";
import { signIn, signInWithGoogle } from "@/lib/auth/actions";
import { AuthFeedback, AuthField, idle, SubmitAuth } from "./shared";

export function LoginForm() {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState(signIn, idle);
  const [identifier, setIdentifier] = useState("");

  return (
    <div className="grid gap-5">
      <form action={action} className="grid gap-4">
        <AuthField
          id="login-identifier"
          name="identifier"
          label={t("identifier")}
          autoCapitalize="none"
          autoComplete="username"
          maxLength={254}
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
        />
        <AuthField
          id="login-password"
          name="password"
          label={t("password")}
          type="password"
          autoComplete="current-password"
          maxLength={128}
        />
        <AuthFeedback state={state} />
        <SubmitAuth label={t("signIn")} pending={pending} screen />
      </form>

      <form action={signInWithGoogle}>
        <LoadingSubmit variant="outline" className="w-full">
          {t("googleSignIn")}
        </LoadingSubmit>
      </form>

      <Link
        className="w-fit text-sm text-primary underline underline-offset-4"
        href="/forgot-password"
      >
        {t("forgotTitle")}
      </Link>
    </div>
  );
}
