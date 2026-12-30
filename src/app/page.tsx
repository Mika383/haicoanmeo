import { StoryHomepage } from "@/components/story/homepage";
import { SiteHeader } from "@/components/site-header";
import { getOwnerSession } from "@/lib/auth/server";
import { localCalendarDate } from "@/lib/profile/fields";
import {
  publicTimeline,
  readHomeSettings,
  readHomeProfiles,
} from "@/lib/story/data";
import "@/components/story/story.css";

export default async function Home() {
  const owner = getOwnerSession().then((session) =>
    session?.user.mustChangePassword === false ? session.user.id : undefined,
  );
  const [home, timeline, viewerId, profiles] = await Promise.all([
    owner.then((id) => readHomeSettings(Boolean(id))),
    publicTimeline(),
    owner,
    owner.then((id) => readHomeProfiles(id)),
  ]);
  return (
    <StoryHomepage
      today={localCalendarDate()}
      start={home.counterPublic || viewerId ? home.start : ""}
      copy={home.copy}
      photos={home.photos}
      people={profiles.cards}
      timeline={timeline}
      navbar={<SiteHeader inOpening />}
      {...(viewerId && profiles.ownerProfile && {
        editorOwner: { id: viewerId, version: home.version, counterPublic: home.counterPublic, profile: profiles.ownerProfile },
      })}
    />
  );
}
