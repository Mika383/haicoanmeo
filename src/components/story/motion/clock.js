import { journeyAnchor } from "../house/journey";

export function setupClockScene(root, ScrollTrigger, house) {
  if (!house?.available) return;
  const stage = root.querySelector(".time-stage");
  let clockLength = 1;
  const trigger = ScrollTrigger.create({
    trigger: stage, pin: true, start: "top top",
    end: () => { clockLength = Math.max(1000, innerHeight * 2.5); return `+=${clockLength + innerHeight}`; },
    onUpdate: () => house.sync(),
    onRefresh(self) { house.measure({clockStart: self.start, clockEnd: self.start + clockLength, duskEnd: self.end + innerHeight, roomStart: self.end + innerHeight}); },
  });
  return {
    positionFor(section) { if (section.id === "counter") return journeyAnchor("counter", house.geometry); },
    usesNativeWheel() { return false; },
    cleanup() { trigger.kill(); },
  };
}
