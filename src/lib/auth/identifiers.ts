import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";

type IdentifierPurpose = "isUsername" | "isGoogleEmail";

export class IdentifierConflict extends Error {
  constructor() {
    super("Login identifier is already in use");
  }
}

export async function assignLoginIdentifier(
  prisma: Prisma.TransactionClient,
  userId: string,
  value: string,
  purpose: IdentifierPurpose,
) {
  const existing = await prisma.loginIdentifier.findUnique({
    where: { value },
  });
  if (existing && existing.userId !== userId) throw new IdentifierConflict();

  if (existing) {
    await prisma.loginIdentifier.update({
      where: { value, userId },
      data: { [purpose]: true },
    });
  } else {
    await prisma.loginIdentifier.create({
      data: { value, userId, [purpose]: true },
    });
  }
}

export async function clearLoginIdentifier(
  prisma: Prisma.TransactionClient,
  userId: string,
  purpose: IdentifierPurpose,
) {
  const identifier = await prisma.loginIdentifier.findFirst({
    where: { userId, [purpose]: true },
  });
  if (!identifier) return;

  const otherPurpose =
    purpose === "isUsername" ? "isGoogleEmail" : "isUsername";
  if (identifier[otherPurpose]) {
    await prisma.loginIdentifier.update({
      where: { value: identifier.value, userId },
      data: { [purpose]: false },
    });
  } else {
    await prisma.loginIdentifier.delete({
      where: { value: identifier.value, userId },
    });
  }
}

export function findLoginIdentifier(value: string) {
  return getPrisma().loginIdentifier.findUnique({
    where: { value },
    select: {
      userId: true,
      isGoogleEmail: true,
      user: { select: { email: true } },
    },
  });
}

export function passwordResetIdentifier(email: string) {
  // This is the identifier written by the installed Better Auth email-otp plugin.
  return `forget-password-otp-${email}`;
}
