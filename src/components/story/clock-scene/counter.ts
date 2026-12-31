import { clockDuration, clockExit, clockTurn, smooth } from "./timing";

export function bindClockCounter(view: HTMLElement) {
  const element = view.querySelector<HTMLElement>("#counter");
  if (!element) throw new Error("Clock counter unavailable");
  const counter = element;
  const hint = view.querySelector<HTMLElement>("[data-clock-hint]");
  const clouds = view.querySelector<HTMLElement>(".clock-atmosphere");
  const motifs = view.querySelector<HTMLElement>(".clock-motif");
  const cord = counter.querySelector<HTMLElement>(".polaroids");
  const beats = [
    ["#counter-title", 0.48, 0],
    [".polaroid", 0.58, 0.10],
    [".counter-values > div", 0.82, 0.06],
    [".date-note", 0.99, 0],
    [".counter-controls", 1.05, 0],
  ] as const;
  const reveal = beats.flatMap(([selector, first, stagger]) =>
    Array.from(counter.querySelectorAll<HTMLElement>(selector), (element, index) => ({
      element,
      beat: first + index * stagger,
      print: selector === ".polaroid",
      previous: -1,
    })),
  );
  const styles = new Map<HTMLElement, Map<string, string>>();
  const attributes = new Map<HTMLElement, [boolean, boolean]>();
  function remember(element: HTMLElement | null, properties: string[]) {
    if (!element) return;
    styles.set(element, new Map(properties.map(name => [name, element.style.getPropertyValue(name)])));
    attributes.set(element, [element.hasAttribute("data-clock-hide"), element.hasAttribute("data-clock-air")]);
  }
  for (const {element, print} of reveal) remember(element, print ? ["opacity", "--print-rise", "--print-swing"] : ["transform"]);
  remember(hint, []); remember(clouds, ["opacity"]); remember(motifs, ["opacity"]); remember(cord, ["--cord-cover"]);
  const initialInert = counter.inert;

  function paint(progress: number, live: boolean) {
    const t = progress * clockDuration;
    const out = t - clockExit;
    const locked = live && progress < 0.999;
    if (counter.inert !== locked) counter.inert = locked;
    const hintOn = live && t >= clockTurn && t < clockExit + 0.05;
    hint?.toggleAttribute("data-clock-hide", !hintOn);
    const motif = live ? smooth(out, 0.78, 1.16) : 1;
    if (motifs) motifs.style.opacity = Math.max(.004, motif).toFixed(3);
    const atmosphere = smooth(out, 0.18, 0.71) * (1 - smooth(out, 0.99, 1.24));
    if (clouds) {
      clouds.style.opacity = live ? (atmosphere * 0.17 + 0.006).toFixed(3) : ".12";
      clouds.toggleAttribute("data-clock-air", !live || out >= 0.19);
    }
    cord?.style.setProperty("--cord-cover", live ? smooth(out, 0.53, 0.72).toFixed(3) : "1");
    reveal.forEach((part) => {
      const { element, beat, print } = part;
      const amount = live ? smooth(out, beat, beat + (print ? 0.18 : 0.17)) : 1;
      if (amount === part.previous) return;
      part.previous = amount;
      if (print) {
        // Warm the backing tile behind the tabletop, then reveal the entire
        // print in a short swing, with the caption at full contrast.
        const shown = amount >= .10;
        element.style.opacity = shown ? "1" : ".004";
        element.style.setProperty("--print-rise", `${8 * (1 - amount)}px`);
        element.style.setProperty("--print-swing", `${-4 * (1 - amount)}deg`);
      } else {
        element.toggleAttribute("data-clock-hide", amount === 0);
        element.style.transform = `translateY(${(16 * (1 - amount)).toFixed(2)}px)`;
      }
    });
  }

  return { paint, dispose() {
    for (const [element, values] of styles) for (const [name, value] of values) {
      if (value) element.style.setProperty(name, value); else element.style.removeProperty(name);
    }
    for (const [element, [hide, air]] of attributes) {
      element.toggleAttribute("data-clock-hide", hide); element.toggleAttribute("data-clock-air", air);
    }
    counter.inert = initialInert;
  } };
}

