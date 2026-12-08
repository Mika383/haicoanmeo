import "server-only";

import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { AccountSecurityPurpose } from "@/generated/prisma/enums";
import { internalAccountEmail } from "@/lib/identity";
import { getPrisma } from "@/lib/prisma";
import { clearLoginIdentifier, passwordResetIdentifier } from "./identifiers";
import { sendAuthCode } from "./mail";
import { authDigest } from "./throttle";

const maxAttempts = 5;
const lifetimeMs = 5 * 60_000;

function codeDigest(
  sessionId: string,
  purpose: AccountSecurityPurpose,
  email: string,
  code: string,
) {
  return authDigest(`google-code:${sessionId}:${purpose}:${email}:${code}`);
}

export async function sendGoogleChallenge(
  sessionId: string,
  purpose: AccountSecurityPurpose,
  email: string,
  locale: string,
) {
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const digest = codeDigest(sessionId, purpose, email, code);
  const expiresAt = new Date(Date.now() + lifetimeMs);
  const challenges = getPrisma().accountSecurityChallenge;

  await challenges.upsert({
    where: { sessionId_purpose: { sessionId, purpose } },
    create: { sessionId, purpose, digest, expiresAt, targetEmail: email },
    update: {
      digest,
      expiresAt,
      attempts: 0,
      approval: null,
      targetEmail: email,
    },
  });

  try {
    await sendAuthCode(
      email,
      code,
      purpose === "LINK_GOOGLE" ? "link" : "unlink",
      locale,
    );
  } catch (error) {
    await challenges.deleteMany({ where: { sessionId, purpose, digest } });
    throw error;
  }
}

export async function consumeGoogleChallenge(
  sessionId: string,
  userId: string,
  purpose: AccountSecurityPurpose,
  code: string,
) {
  return getPrisma().$transaction(async (prisma) => {
    const challenge = await prisma.accountSecurityChallenge.findUnique({
      where: { sessionId_purpose: { sessionId, purpose } },
    });
    if (!challenge?.targetEmail) return null;

    const match = timingSafeEqual(
      Buffer.from(challenge.digest, "hex"),
      Buffer.from(
        codeDigest(sessionId, purpose, challenge.targetEmail, code),
        "hex",
      ),
    );
    const filter = {
      id: challenge.id,
      digest: challenge.digest,
      approval: null,
      attempts: { lt: maxAttempts },
      expiresAt: { gt: new Date() },
    };
    if (!match) {
      await prisma.accountSecurityChallenge.updateMany({
        where: filter,
        data: { attempts: { increment: 1 } },
      });
      return null;
    }

    if (purpose === "LINK_GOOGLE") {
      const approval = randomUUID();
      const authorized = await prisma.accountSecurityChallenge.updateMany({
        where: filter,
        data: { approval, expiresAt: new Date(Date.now() + lifetimeMs) },
      });
      return authorized.count
        ? ({ purpose, approval, email: challenge.targetEmail } as const)
        : null;
    }

    const consumed = await prisma.accountSecurityChallenge.deleteMany({
      where: filter,
    });
    if (!consumed.count) return null;

    const alias = await prisma.loginIdentifier.findUnique({
      where: { value: challenge.targetEmail },
    });
    if (!alias?.isGoogleEmail || alias.userId !== userId) return null;

    const unlinked = await prisma.account.deleteMany({
      where: { userId, providerId: "google" },
    });
    if (!unlinked.count) return null;

    await clearLoginIdentifier(prisma, userId, "isGoogleEmail");
    await prisma.user.update({
      where: { id: userId },
      data: { email: internalAccountEmail(userId), emailVerified: false },
    });
    await prisma.verification.deleteMany({
      where: { identifier: passwordResetIdentifier(challenge.targetEmail) },
    });
    await prisma.session.deleteMany({
      where: { userId, id: { not: sessionId } },
    });
    await prisma.authAudit.create({
      data: { actorUserId: userId, action: "GOOGLE_UNLINKED" },
    });
    return { purpose } as const;
  });
}
