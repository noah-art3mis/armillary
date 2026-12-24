import type { Point, Figure } from "./constellations.ts";
import hyg from "./hyg-stars.json" with { type: "json" };
import { catalog, observations, sources } from "./star-data.ts";
import { translate } from "./language.ts";

type Source = keyof typeof sources;
export { sources };

// Distances in parsecs from Oplištilová et al. 2025, §2.5. The magnitudes
// still come from the same D3-Celestial records as the chart coordinates.
const belt: Record<number, number> = { 25930: 381, 26311: 384, 26727: 386 };
export function starDetails(hip: number) {
  const [bayer, bv, color] = catalog[hip];
  const [kind, factSource, observation] = observations[hip];
  const [parsecs, type] = hyg[String(hip) as keyof typeof hyg] as [
    number,
    string,
  ];
  const distance = (belt[hip] ?? parsecs) * 3.262;
  return {
    bayer,
    bv,
    color,
    kind,
    factSource,
    observation,
    spectrum: hip === 54061 ? "K0 III" : type,
    typeSource: hip === 54061 ? "pepsi" : "hyg",
    lightYears:
      hip === 27989 ? 650 : Number(distance.toPrecision(hip in belt ? 3 : 2)),
    distanceSource: hip === 27989 ? "hubble" : hip in belt ? "belt" : "hyg",
  } as const;
}

export function renderStar(tip: HTMLElement, point: Point, figure: Figure) {
  const locale = document.documentElement.lang;
  const t = translate(locale);
  const star = starDetails(point.hip);
  const number = (value: number) => value.toLocaleString(locale);
  const text = (selector: string, value: string) => {
    tip.querySelector(selector)!.textContent = value;
  };
  text("strong", point.name);
  text("small", "HIP " + point.hip);
  text(".star-figure", figure.name);
  text(".star-bayer", star.bayer);
  text(".star-fact", t(star.observation));
  tip.style.setProperty("--starlight", star.color);
  // The displayed B−V scale runs from −0.3 to +1.7.
  tip.style.setProperty("--location", ((star.bv + 0.3) / 2) * 100 + "%");
  const list = tip.querySelector("dl")!;
  const links = tip.querySelector("nav")!;
  list.replaceChildren();
  links.replaceChildren();
  const used = new Map<Source, number>();
  function cite(key: Source) {
    if (!used.has(key)) {
      const [name, url] = sources[key];
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noreferrer";
      used.set(key, used.size + 1);
      link.textContent = used.get(key) + " " + name;
      links.append(link);
    }
    const marker = document.createElement("sup");
    marker.textContent = String(used.get(key));
    return marker;
  }
  tip.querySelector(".star-fact")!.append(cite(star.factSource));
  function row(label: string, value: string, key: Source) {
    const term = document.createElement("dt");
    term.textContent = t(label);
    const detail = document.createElement("dd");
    detail.append(value, cite(key));
    list.append(term, detail);
  }
  row(
    "Distance",
    "≈ " + number(star.lightYears) + " " + t("light-years"),
    star.distanceSource,
  );
  row(star.kind, star.spectrum, star.typeSource);
  row("Catalog magnitude", number(point.mag), "d3");
  row("Color index (B−V)", (star.bv > 0 ? "+" : "") + number(star.bv), "d3");
  tip.scrollTop = 0;
}
