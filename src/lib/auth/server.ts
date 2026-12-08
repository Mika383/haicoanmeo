import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import {
  addOAuthServerContext,
  APIError,
  createAuthMiddleware,
  getOAuthState,
} from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { googleEmailSchema } from "@/lib/identity";
import { getPrisma } from "@/lib/prisma";
import { assignLoginIdentifier } from "./identifiers";
import { sendAuthCode } from "./mail";

const authEnvironment = z.object({
  BETTER_AUTH_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
});
const googleLinkApproval = new AsyncLocalStorage<string>();

type GoogleLinkContext = {
  transaction: Prisma.TransactionClient;
  sessionId: string;
  userId: string;
  approvedEmail?: string;
};

function createAuth(link?: GoogleLinkContext) {
  const settings = authEnvironment.safeParse(process.env);
  if (!settings.success)
    throw new Error("Authentication settings are incomplete");

  const env = settings.data;
  const prisma = getPrisma();

  return betterAuth({
    appName: "Hai Con Mèo",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: prismaAdapter(link?.transaction ?? prisma, {
      provider: "postgresql",
      transaction: !link,
    }),
    logger: { disabled: true },
    hooks: {
      before: createAuthMiddleware(async (context) => {
        if (context.path !== "/link-social") return;
        const approval = googleLinkApproval.getStore();
        if (!approval)
          throw new APIError("FORBIDDEN", {
            code: "google_link_verification_required",
          });
        await addOAuthServerContext({ linkApproval: approval });
      }),
    },
    user: {
      async validateUserInfo({ user, source }) {
        if (source.action !== "link-account") return;

        const rejected = { error: "google_link_verification_required" };
        const email = googleEmailSchema.safeParse(user.email);
        const oauthState = await getOAuthState();
        const approval = oauthState?.serverContext?.linkApproval;
        if (
          !link ||
          !email.success ||
          user.emailVerified !== true ||
          user.id !== link.userId ||
          source.oauth?.providerId !== "google" ||
          typeof approval !== "string"
        )
          return rejected;

        const consumed =
          await link.transaction.accountSecurityChallenge.deleteMany({
            where: {
              sessionId: link.sessionId,
              purpose: "LINK_GOOGLE",
              approval,
              targetEmail: email.data,
              expiresAt: { gt: new Date() },
            },
          });
        if (!consumed.count) return rejected;

        link.approvedEmail = email.data;
      },
      additionalFields: {
        ownerSlot: { type: "string", required: true, input: false },
        mustChangePassword: {
          type: "boolean",
          defaultValue: true,
          input: false,
        },
      },
    },
    session: { cookieCache: { enabled: false } },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      async onPasswordReset({ user }) {
        await prisma.$transaction([
          prisma.user.update({
            where: { id: user.id },
            data: { mustChangePassword: false },
          }),
          prisma.authAudit.create({
            data: { actorUserId: user.id, action: "PASSWORD_RESET" },
          }),
        ]);
      },
    },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        prompt: "select_account",
        disableSignUp: true,
        requireEmailVerification: true,
      },
    },
    account: {
      encryptOAuthTokens: true,
      updateAccountOnSignIn: false,
      accountLinking: {
        disableImplicitLinking: true,
        allowDifferentEmails: true,
      },
    },
    rateLimit: { enabled: true, storage: "database" },
    plugins: [
      emailOTP({
        disableSignUp: true,
        expiresIn: 300,
        allowedAttempts: 5,
        storeOTP: "hashed",
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== "forget-password") return;
          const locale = await getLocale();
          after(async () => {
            try {
              await sendAuthCode(email, otp, "reset", locale);
            } catch {
              console.error(
                JSON.stringify({
                  level: "error",
                  source: "auth.mail",
                  message: "Password reset email failed",
                }),
              );
            }
          });
        },
      }),
      nextCookies(),
    ],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  return (auth ??= createAuth());
}

export async function beginGoogleLink(
  approval: string,
  email: string,
  callbackURL: string,
  errorCallbackURL: string,
) {
  return googleLinkApproval.run(approval, async () => {
    const result = await getAuth().api.linkSocialAccount({
      headers: await headers(),
      body: {
        provider: "google",
        callbackURL,
        errorCallbackURL,
        disableRedirect: true,
        loginHint: email,
      },
    });
    return result.url;
  });
}

export async function handleGoogleCallback(request: Request) {
  const session = await getAuth().api.getSession({
    headers: request.headers,
    query: { disableRefresh: true },
  });
  if (
    !session ||
    session.user.mustChangePassword !== false ||
    (session.user.ownerSlot !== "FIRST" && session.user.ownerSlot !== "SECOND")
  ) {
    return getAuth().handler(request);
  }

  try {
    return await getPrisma().$transaction(
      async (transaction) => {
        const link: GoogleLinkContext = {
          transaction,
          sessionId: session.session.id,
          userId: session.user.id,
        };
        const response = await createAuth(link).handler(request);
        if (!link.approvedEmail) return response;

        const location = response.headers.get("location");
        const destination = location && new URL(location, request.url);
        if (
          !destination ||
          destination.pathname !== "/manage/security" ||
          destination.searchParams.get("google") !== "linked"
        ) {
          throw new Error("Google linkage did not complete");
        }

        await transaction.user.update({
          where: { id: link.userId },
          data: { email: link.approvedEmail, emailVerified: true },
        });
        await assignLoginIdentifier(
          transaction,
          link.userId,
          link.approvedEmail,
          "isGoogleEmail",
        );
        await transaction.authAudit.create({
          data: { actorUserId: link.userId, action: "GOOGLE_LINKED" },
        });
        return response;
      },
      { timeout: 25_000 },
    );
  } catch {
    console.error(
      JSON.stringify({
        level: "error",
        source: "auth",
        operation: "google-callback",
      }),
    );
    return Response.redirect(
      new URL("/manage/security?google=error", request.url),
    );
  }
}

export const getOwnerSession = cache(async () => {
  const authSession = await getAuth().api.getSession({
    headers: await headers(),
  });
  if (
    authSession?.user.ownerSlot === "FIRST" ||
    authSession?.user.ownerSlot === "SECOND"
  ) {
    return authSession;
  }
  return null;
});

export async function requireOwner() {
  const session = await getOwnerSession();
  if (!session) redirect("/login");
  if (session.user.mustChangePassword !== false) redirect("/first-login");
  return session;
}
