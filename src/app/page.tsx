import { StoryHomepage } from "@/components/story/homepage";
import { SiteHeader } from "@/components/site-header";
import { getOwnerSession } from "@/lib/auth/server";
import { localCalendarDate } from "@/lib/profile/fields";
import {
  publicTimeline,
  readHomeSettings,
  readProfileCards,
} from "@/lib/story/data";
import "@/components/story/story.css";

export default async function Home() {
  const [home, timeline, session] = await Promise.all([
    readHomeSettings(),
    publicTimeline(),
    getOwnerSession(),
  ]);
  const viewerId =
    session?.user.mustChangePassword === false ? session.user.id : undefined;
  const [people, publicPeople] = await Promise.all([
    readProfileCards(viewerId),
    viewerId ? readProfileCards() : undefined,
  ]);
  return (
    <StoryHomepage
      today={localCalendarDate()}
      start={home.counterPublic || viewerId ? home.start : ""}
      copy={home.copy}
      photos={home.photos}
      people={people}
      timeline={timeline}
      navbar={<SiteHeader inOpening />}
      {...(viewerId && publicPeople && {
        editorOwner: { id: viewerId, version: home.version, counterPublic: home.counterPublic, publicPeople },
      })}
    />
  );
}
