import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AuthPanel } from "@/components/auth/panel";
import { ProfileForm } from "@/components/profile-form";
import { requireOwner } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";
import { localCalendarDate } from "@/lib/profile/fields";

export default async function ProfilePage() {
  const { user } = await requireOwner();
  const [t, profile] = await Promise.all([
    getTranslations("profile"),
    getPrisma().user.findUnique({
      where: { id: user.id },
      select: {
        name: true,
        gender: true,
        dateOfBirth: true,
        profileVersion: true,
        loginIdentifiers: {
          where: { isUsername: true },
          select: { value: true },
          take: 1,
        },
      },
    }),
  ]);
  if (!profile) notFound();

  return (
    <AuthPanel title={t("title")}>
      <ProfileForm
        today={localCalendarDate()}
        initial={{
          username: profile.loginIdentifiers[0]?.value ?? "",
          name: profile.name,
          dateOfBirth: profile.dateOfBirth?.toISOString().slice(0, 10) ?? "",
          gender: profile.gender ?? "",
          version: profile.profileVersion,
        }}
      />
    </AuthPanel>
  );
}
