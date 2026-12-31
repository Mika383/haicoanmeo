import { journeyAnchor, letterScreens } from "../house/journey";

export function setupLetterOpening(root, ScrollTrigger, house) {
  if (!house?.available) return;
  const chapter = root.querySelector("#about-us");
  const stage = chapter.querySelector(".letter-stage");
  const trigger = ScrollTrigger.create({
    trigger: chapter, pin: stage, start: "top top",
    end: () => `+=${Math.round(stage.clientHeight * letterScreens)}`,
    onUpdate: () => house.sync(),
    onRefresh(self) { house.measure({letterStart: self.start, letterEnd: self.end}); },
  });
  return {
    positionFor(section) {
      return journeyAnchor(section.id, house.geometry);
    },
    cleanup() { trigger.kill(); },
  };
}
