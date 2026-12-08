"use server";

import { isAPIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import {
  googleEmailSchema,
  internalAccountEmail,
  loginIdentifierSchema,
} from "@/lib/identity";
import { getPrisma } from "@/lib/prisma";
import type { AuthFormState } from "./form-state";
import {
  consumeGoogleChallenge,
  sendGoogleChallenge,
} from "./google-challenge";
import { findLoginIdentifier } from "./identifiers";
import {
  beginGoogleLink,
  getAuth,
  getOwnerSession,
  requireOwner,
} from "./server";
import { takeAuthAttempt } from "./throttle";

const invalid = { status: "invalid" } as const;
const throttled = { status: "throttled" } as const;
const failed = { status: "failed" } as const;
const changed = { status: "changed" } as const;
const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/);
const passwordSchema = z.string().min(12).max(128);
const fifteenMinutes = 15 * 60_000;

function authOrigin(path: string) {
  const baseUrl = process.env.BETTER_AUTH_URL;
  if (!baseUrl) throw new Error("BETTER_AUTH_URL is missing");
  return new URL(path, baseUrl).toString();
}

function authFailure(operation: string, error: unknown): AuthFormState {
  if (isAPIError(error) && error.statusCode < 500) return invalid;

  console.error(JSON.stringify({ level: "error", source: "auth", operation }));
  return failed;
}

function parseNewPassword(form: FormData) {
  const password = passwordSchema.safeParse(form.get("password"));
  if (!password.success || password.data !== form.get("confirmation"))
    return null;
  return password.data;
}

export async function signIn(
  _state: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const login = loginIdentifierSchema.safeParse(form.get("identifier"));
  const password = z.string().min(1).max(128).safeParse(form.get("password"));
  if (!login.success || !password.success) return invalid;

  try {
    if (!(await takeAuthAttempt("login-global", "all", 120, fifteenMinutes)))
      return throttled;
    const identifier = await findLoginIdentifier(login.data);
    if (
      !(await takeAuthAttempt(
        "login-account",
        identifier?.userId ?? login.data,
        12,
        fifteenMinutes,
      ))
    )
      return throttled;

    await getAuth().api.signInEmail({
      headers: await headers(),
      body: {
        email: identifier?.user.email ?? internalAccountEmail("unknown"),
        password: password.data,
      },
    });
  } catch (error) {
    return authFailure("sign-in", error);
  }
  redirect("/manage/security");
}

export async function signInWithGoogle() {
  let providerUrl: string | undefined;
  try {
    if (await takeAuthAttempt("google-sign-in", "all", 60, 60_000)) {
      const result = await getAuth().api.signInSocial({
        headers: await headers(),
        body: {
          provider: "google",
          callbackURL: authOrigin("/manage/security"),
          errorCallbackURL: authOrigin("/login?google=error"),
          disableRedirect: true,
        },
      });
      providerUrl = result.url;
    }
  } catch (error) {
    authFailure("google-sign-in", error);
  }
  redirect(providerUrl || "/login?google=error");
}

export async function signOut() {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/login");
}

export async function requestPasswordReset(
  _state: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const email = googleEmailSchema.safeParse(form.get("email"));
  if (!email.success) return invalid;

  try {
    if (!(await takeAuthAttempt("reset-global", "all", 30, fifteenMinutes)))
      return throttled;
    if (!(await takeAuthAttempt("reset-email", email.data, 3, fifteenMinutes)))
      return throttled;

    const alias = await findLoginIdentifier(email.data);
    if (alias?.isGoogleEmail && alias.user.email === email.data) {
      await getAuth().api.requestPasswordResetEmailOTP({
        headers: await headers(),
        body: { email: email.data },
      });
    }
    return { status: "sent", email: email.data };
  } catch (error) {
    return authFailure("request-password-reset", error);
  }
}

export async function resetPassword(
  _state: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const email = googleEmailSchema.safeParse(form.get("email"));
  const otp = otpSchema.safeParse(form.get("code"));
  const password = parseNewPassword(form);
  if (!email.success || !otp.success || !password) return invalid;

  try {
    if (
      !(await takeAuthAttempt("reset-submit-global", "all", 60, fifteenMinutes))
    )
      return throttled;
    if (!(await takeAuthAttempt("reset-submit", email.data, 8, fifteenMinutes)))
      return throttled;

    const alias = await findLoginIdentifier(email.data);
    if (!alias?.isGoogleEmail || alias.user.email !== email.data)
      return invalid;

    await getAuth().api.resetPasswordEmailOTP({
      headers: await headers(),
      body: { email: email.data, otp: otp.data, password },
    });
  } catch (error) {
    return authFailure("reset-password", error);
  }
  redirect("/login?reset=success");
}

export async function changePassword(
  _state: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const session = await getOwnerSession();
  if (!session) redirect("/login");

  const current = z
    .string()
    .min(1)
    .max(128)
    .safeParse(form.get("currentPassword"));
  const password = parseNewPassword(form);
  if (!current.success || !password || current.data === password)
    return invalid;

  const prisma = getPrisma();
  const userId = session.user.id;
  try {
    if (!(await takeAuthAttempt("change-password", userId, 8, fifteenMinutes)))
      return throttled;

    const account = await prisma.account.findUnique({
      where: { userId_providerId: { userId, providerId: "credential" } },
      select: { id: true, password: true },
    });
    if (!account?.password) return invalid;

    const previousHash = account.password;
    const credentials = (await getAuth().$context).password;
    if (
      !(await credentials.verify({
        hash: previousHash,
        password: current.data,
      }))
    )
      return invalid;

    const newHash = await credentials.hash(password);
    const committed = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.account.updateMany({
        where: { id: account.id, password: previousHash },
        data: { password: newHash },
      });
      if (!updated.count) return false;

      await transaction.user.update({
        where: { id: userId },
        data: { mustChangePassword: false },
      });
      await transaction.session.deleteMany({
        where: { userId, id: { not: session.session.id } },
      });
      await transaction.authAudit.create({
        data: { actorUserId: userId, action: "PASSWORD_CHANGED" },
      });
      return true;
    });
    if (!committed) return invalid;
  } catch (error) {
    return authFailure("change-password", error);
  }

  if (session.user.mustChangePassword !== false) {
    revalidatePath("/", "layout");
    redirect("/manage/security?welcome=1");
  }
  return changed;
}

const googlePurpose = z.enum(["LINK_GOOGLE", "UNLINK_GOOGLE"]);

export async function requestGoogleCode(
  _state: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const session = await requireOwner();
  const purpose = googlePurpose.safeParse(form.get("purpose"));
  if (!purpose.success) return invalid;

  try {
    const existing = await getPrisma().loginIdentifier.findFirst({
      where: {
        userId: session.user.id,
        isGoogleEmail: true,
      },
      select: { value: true },
    });
    if (Boolean(existing) !== (purpose.data === "UNLINK_GOOGLE"))
      return invalid;

    if (
      !(await takeAuthAttempt("google-otp", session.user.id, 3, fifteenMinutes))
    )
      return throttled;

    const email =
      purpose.data === "LINK_GOOGLE"
        ? googleEmailSchema.safeParse(form.get("email"))
        : googleEmailSchema.safeParse(existing?.value);
    if (!email.success) return invalid;
    if (purpose.data === "LINK_GOOGLE") {
      const claimed = await findLoginIdentifier(email.data);
      if (claimed && claimed.userId !== session.user.id)
        return { status: "conflict" };
    }

    await sendGoogleChallenge(
      session.session.id,
      purpose.data,
      email.data,
      await getLocale(),
    );
    return { status: "sent", email: email.data };
  } catch (error) {
    return authFailure("send-google-code", error);
  }
}

export async function confirmGoogleChange(
  _state: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const session = await requireOwner();
  const purpose = googlePurpose.safeParse(form.get("purpose"));
  const otp = otpSchema.safeParse(form.get("code"));
  if (!purpose.success || !otp.success) return invalid;

  let providerUrl: string | undefined;
  try {
    const verified = await consumeGoogleChallenge(
      session.session.id,
      session.user.id,
      purpose.data,
      otp.data,
    );
    if (!verified) return invalid;
    if (verified.purpose === "UNLINK_GOOGLE") {
      revalidatePath("/manage/security");
      return changed;
    }

    providerUrl = await beginGoogleLink(
      verified.approval,
      verified.email,
      authOrigin("/manage/security?google=linked"),
      authOrigin("/manage/security?google=error"),
    );
  } catch (error) {
    return authFailure("change-google-link", error);
  }

  if (!providerUrl) return failed;
  redirect(providerUrl);
}
