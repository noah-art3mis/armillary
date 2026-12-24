import type { transport } from "./transport.ts";
import type { Translate } from "./panel-search.ts";
import { element as $ } from "./elements.ts";
import { writable } from "svelte/store";
export type Sample = {
  id: string;
  claim: string;
  date?: string;
  endPublishedDate?: string;
  metadata?: Record<
    string,
    string | boolean | string[] | null | number | undefined
  >;
};
const comparisonColumns = [
  ["speaker", "Speaker"],
  ["reportingSource", "Reporting source"],
  ["location", "Location"],
  ["types", "Claim type"],
  ["strategies", "Checking strategy"],
  ["answerTypes", "Answer types"],
  ["formats", "Source formats"],
  ["reannotation", "Required reannotation"],
];

export const datasets = [
  {
    id: "averitec",
    name: "AVeriTeC",
    licence: [
      "CC BY-NC 4.0",
      "https://creativecommons.org/licenses/by-nc/4.0/",
    ],
    credit: "AVeriTeC · Schlichtkrull et al.",
    columns: comparisonColumns,
    url: "https://fever.ai/dataset/averitec.html",
    description:
      "Claims with questions, answers and web sources explaining each verdict (dev set only).",
  },
  {
    id: "druid",
    name: "DRUID",
    licence: ["MIT", "https://opensource.org/license/mit"],
    credit: "DRUID · Hagström et al.",
    columns: [
      ["claimant", "Claimant or subject"],
      ["passages", "Passages"],
      ["sources", "Sources"],
      ["earliest", "Earliest evidence"],
      ["latest", "Latest evidence"],
    ],
    url: "https://huggingface.co/datasets/copenlu/druid",
    description:
      "Evidence passages annotated for relevance and whether they support or contradict a claim (single split).",
  },
  {
    id: "multifc-dev",
    name: "MultiFC",
    credit: "MultiFC · Augenstein et al.",
    columns: [
      ["linkHost", "Link host"],
      ["speaker", "Speaker"],
      ["checker", "Fact-checker"],
      ["categories", "Categories"],
      ["published", "Fact-check date"],
    ],
    url: "https://huggingface.co/datasets/pszemraj/multi_fc",
    description:
      "Claims from multiple fact-checking publishers, each with its own rating system (dev set only).",
  },
  {
    id: "factck",
    name: "FACTCK.BR",
    credit: "FACTCK.BR · jghm-f",
    licence: [
      "MIT",
      "https://github.com/jghm-f/FACTCK.BR/blob/57e25d742ea14cb912069d3f6e9a0333477bc9c3/LICENSE",
    ],
    columns: [
      ["checker", "Fact-checker"],
      ["published", "Fact-check date"],
    ],
    url: "https://github.com/jghm-f/FACTCK.BR",
    description:
      "Brazilian fact-checks in Portuguese. Dates are publication dates and do not set a search cutoff.",
  },
];

export type Dataset = (typeof datasets)[number];
export type BenchmarkSession = {
  hosted: () => boolean;
  api: ReturnType<typeof transport>["api"];
  t: Translate;
  openSample: (item: Sample) => void;
};
export const benchmarkRequests = writable<BenchmarkSession>();
export function installBenchmarks({
  busy,
  ...session
}: BenchmarkSession & { busy: () => boolean }) {
  $("browse-averitec").onclick = () => {
    $("menu").hidePopover();
    if (!busy()) benchmarkRequests.set(session);
  };
}

export function matchingCases(cases: Sample[], search: string) {
  const query = search.trim().toLowerCase();
  const matches: number[] = [];
  cases.forEach((item, index) => {
    if ((item.id + " " + item.claim).toLowerCase().includes(query))
      matches.push(index);
  });
  return matches;
}

export function shuffled(cases: Sample[], matches: number[]) {
  const next = cases.slice();
  // Shuffle only matching positions, always leading with a different case.
  for (let i = 0; i < matches.length - 1; i++) {
    const start = i === 0 ? 1 : i;
    const j = start + Math.floor(Math.random() * (matches.length - start));
    const a = matches[i],
      b = matches[j];
    [next[a], next[b]] = [next[b], next[a]];
  }
  return next;
}

export function metadata(item: Sample, key: string, t: Translate) {
  const value = item.metadata?.[key];
  if (
    key === "categories" &&
    typeof value === "string" &&
    value.startsWith("['") &&
    value.endsWith("']")
  )
    return value.slice(2, -2).split("', '").join(", ");
  if (Array.isArray(value)) return value.length ? value : "–";
  if (typeof value === "boolean") return t(value ? "Yes" : "No");
  return value === "" || value == null ? "–" : String(value);
}
