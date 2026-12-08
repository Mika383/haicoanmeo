"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import {
  assignLoginIdentifier,
  clearLoginIdentifier,
  IdentifierConflict,
} from "@/lib/auth/identifiers";
import { requireOwner } from "@/lib/auth/server";
import { loginIdentifierSchema } from "@/lib/identity";
import { getPrisma } from "@/lib/prisma";
import { localCalendarDate, profileGenders, type ProfileState } from "./fields";

const profileSchema = z.object({
  username: loginIdentifierSchema,
  name: z.string().trim().min(1).max(100),
  dateOfBirth: z.union([
    z.literal(""),
    z.iso
      .date()
      .refine((date) => date > "0000-12-31" && date <= localCalendarDate()),
  ]),
  gender: z.union([z.literal(""), z.enum(profileGenders)]),
  version: z.coerce.number().int().nonnegative(),
});

export async function saveProfile(
  _state: ProfileState,
  form: FormData,
): Promise<ProfileState> {
  const {
    user: { id },
  } = await requireOwner();
  const values = profileSchema.safeParse(Object.fromEntries(form));
  if (!values.success) {
    const field = values.error.issues[0]?.path[0];
    if (
      field === "username" ||
      field === "name" ||
      field === "dateOfBirth" ||
      field === "gender"
    ) {
      return { status: "invalid", field };
    }
    return { status: "invalid" };
  }

  const { username, name, dateOfBirth, gender, version } = values.data;
  try {
    const result = await getPrisma().$transaction(async (transaction) => {
      const updated = await transaction.user.updateMany({
        where: { id, profileVersion: version },
        data: {
          name,
          dateOfBirth: dateOfBirth
            ? new Date(`${dateOfBirth}T00:00:00Z`)
            : null,
          gender: gender || null,
          profileVersion: { increment: 1 },
        },
      });
      if (!updated.count) return false;

      const previous = await transaction.loginIdentifier.findFirst({
        where: { userId: id, isUsername: true },
      });
      if (previous?.value !== username) {
        await clearLoginIdentifier(transaction, id, "isUsername");
        await assignLoginIdentifier(transaction, id, username, "isUsername");
        await transaction.authAudit.create({
          data: { actorUserId: id, action: "USERNAME_CHANGED" },
        });
      }
      await transaction.authAudit.create({
        data: { actorUserId: id, action: "PROFILE_UPDATED" },
      });
      return true;
    });
    if (!result) return { status: "stale" };
  } catch (error) {
    if (
      error instanceof IdentifierConflict ||
      (error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002")
    ) {
      return { status: "conflict", field: "username" };
    }
    console.error(
      JSON.stringify({
        level: "error",
        source: "profile",
        operation: "save-profile",
      }),
    );
    return { status: "failed" };
  }

  revalidatePath("/manage/security");
  revalidatePath("/");
  return { status: "changed", saved: { ...values.data, version: version + 1 } };
}
