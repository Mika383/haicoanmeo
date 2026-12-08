"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { confirmGoogleChange, requestGoogleCode } from "@/lib/auth/actions";
import { AuthFeedback, AuthField, idle, OtpField, SubmitAuth } from "./shared";

export function GoogleLinkForm({ email }: { email: string | null }) {
  const t = useTranslations("auth");
  const [request, requestAction, sending] = useActionState(
    requestGoogleCode,
    idle,
  );
  const [verify, verifyAction, verifying] = useActionState(
    confirmGoogleChange,
    idle,
  );
  const linked = Boolean(email);
  const purpose = linked ? "UNLINK_GOOGLE" : "LINK_GOOGLE";
  const actionLabel = t(linked ? "unlinkGoogle" : "linkGoogle");

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant={linked ? "outline" : "default"}>
          {actionLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{actionLabel}</DialogTitle>
        <DialogDescription>
          {email ? t("googleCodeDescription", { email }) : t("googlePickEmail")}
        </DialogDescription>
        <form action={requestAction} className="grid gap-3">
          <input type="hidden" name="purpose" value={purpose} />
          {!linked && (
            <AuthField
              id="google-link-email"
              name="email"
              label={t("googleEmail")}
              type="email"
              maxLength={254}
              defaultValue={request.email}
            />
          )}
          <AuthFeedback state={request} />
          <SubmitAuth
            label={t(request.status === "sent" ? "resendCode" : "sendCode")}
            pending={sending}
          />
        </form>
        {request.status === "sent" && (
          <form action={verifyAction} className="grid gap-3">
            {request.email && (
              <p role="status" className="text-sm text-muted-foreground">
                {t("googleCodeSentTo", { email: request.email })}
              </p>
            )}
            <input type="hidden" name="purpose" value={purpose} />
            <OtpField id="google-link-code" />
            <AuthFeedback state={verify} />
            <SubmitAuth
              label={t(linked ? "confirmUnlink" : "continueToGoogle")}
              pending={verifying}
            />
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
