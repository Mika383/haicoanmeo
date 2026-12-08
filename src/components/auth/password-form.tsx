"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { changePassword } from "@/lib/auth/actions";
import type { AuthFormState } from "@/lib/auth/form-state";
import {
  AuthFeedback,
  AuthField,
  idle,
  NewPasswordFields,
  SubmitAuth,
} from "./shared";

export function PasswordForm() {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState(changePassword, idle);
  const [confirmation, setConfirmation] = useState<AuthFormState | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const formId = useId();

  return (
    <>
      <form id={formId} ref={formRef} action={action} className="grid gap-4">
        <AuthField
          id={`${formId}-current`}
          name="currentPassword"
          label={t("currentPassword")}
          type="password"
          autoComplete="current-password"
          maxLength={128}
        />
        <NewPasswordFields prefix={formId} />
        <AuthFeedback state={state} />
        <Button
          type="button"
          onClick={() =>
            setConfirmation(formRef.current?.reportValidity() ? state : null)
          }
          disabled={pending}
        >
          {t("changePassword")}
        </Button>
      </form>

      <Dialog
        open={confirmation === state}
        onOpenChange={(open) => setConfirmation(open ? state : null)}
      >
        <DialogContent>
          <DialogTitle>{t("confirmPasswordChange")}</DialogTitle>
          <DialogDescription>{t("passwordOtherSessions")}</DialogDescription>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("cancel")}
              </Button>
            </DialogClose>
            <SubmitAuth
              label={t("changePassword")}
              pending={pending}
              form={formId}
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
