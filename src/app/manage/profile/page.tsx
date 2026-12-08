import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ProfileForm } from "@/components/profile-form";
import {
  StoryManageSection,
  StoryManageShell,
} from "@/components/story/manage-shell";
import { requireOwner } from "@/lib/auth/server";
import { getPrisma } from "@/lib/prisma";
import { localCalendarDate } from "@/lib/profile/fields";

export default async function ProfilePage() {
  const { user } = await requireOwner();
  const [t, story, profile] = await Promise.all([
    getTranslations("profile"),
    getTranslations("story"),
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
    <StoryManageShell section="account" title={t("title")}>
      <StoryManageSection title={story("accountDetails")}>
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
      </StoryManageSection>
    </StoryManageShell>
  );
}
