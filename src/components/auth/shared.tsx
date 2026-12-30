"use client";

import { cn } from "cn";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ComponentProps } from "react";
import { LoadingInline, useScreenLoading } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthFormState } from "@/lib/auth/form-state";

export const idle: AuthFormState = { status: "idle" };

function PasswordInput({
  id,
  className,
  disabled,
  ...props
}: ComponentProps<"input"> & { id: string }) {
  const t = useTranslations("auth");
  const [visible, setVisible] = useState(false);
  const label = t(visible ? "hidePassword" : "showPassword");
  const Icon = visible ? EyeOffIcon : EyeIcon;

  return (
    <div className="relative">
      <Input
        {...props}
        id={id}
        type={visible ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        disabled={disabled}
        className={cn("h-11 pe-12 [&::-ms-reveal]:hidden", className)}
      />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="absolute end-0 top-0 size-11 rounded-lg text-muted-foreground"
        aria-label={label}
        aria-controls={id}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setVisible((current) => !current)}
      >
        <Icon aria-hidden="true" />
      </Button>
    </div>
  );
}

export function AuthField({
  label,
  id,
  type,
  ...props
}: ComponentProps<"input"> & { label: string; id: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {type === "password" ? (
        <PasswordInput id={id} required {...props} />
      ) : (
        <Input id={id} type={type} required {...props} />
      )}
    </div>
  );
}

export function OtpField({ id }: { id: string }) {
  const t = useTranslations("auth");
  return (
    <AuthField
      id={id}
      name="code"
      label={t("code")}
      autoComplete="one-time-code"
      inputMode="numeric"
      pattern="[0-9]{6}"
      maxLength={6}
    />
  );
}

export function NewPasswordFields({ prefix }: { prefix: string }) {
  const t = useTranslations("auth");
  return (
    <>
      <AuthField
        id={`${prefix}-password`}
        name="password"
        label={t("newPassword")}
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={128}
        aria-describedby={`${prefix}-hint`}
      />
      <p id={`${prefix}-hint`} className="text-sm text-muted-foreground">
        {t("passwordHint")}
      </p>
      <AuthField
        id={`${prefix}-confirm`}
        name="confirmation"
        label={t("confirmation")}
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={128}
      />
    </>
  );
}

export function AuthFeedback({ state }: { state: AuthFormState }) {
  const t = useTranslations("auth");
  const { status } = state;
  if (status === "idle" || status === "sent") return null;
  if (status === "changed")
    return (
      <p role="status" className="text-sm">
        {t("feedback.changed")}
      </p>
    );
  return (
    <p role="alert" className="text-sm text-destructive">
      {t(`feedback.${status}`)}
    </p>
  );
}

export function SubmitAuth({
  label,
  pending,
  form,
  screen = false,
}: {
  label: string;
  pending: boolean;
  form?: string;
  screen?: boolean;
}) {
  const t = useTranslations("auth");
  useScreenLoading(screen && pending);
  return (
    <Button type="submit" form={form} disabled={pending}>
      {pending && !screen ? <LoadingInline>{t("working")}</LoadingInline> : label}
    </Button>
  );
}
