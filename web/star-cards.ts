import hyg from "./hyg-stars.json" with { type: "json" };
import { catalog, observations, sources } from "./star-data.ts";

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
