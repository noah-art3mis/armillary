import examples from "../examples/veritrace.json" with { type: "json" };
const debate = examples.find((e) => e.id === "springfield")!;
const transcript =
  "https://www.presidency.ucsb.edu/documents/presidential-debate-philadelphia-pennsylvania";
const reports =
  "https://politifact.com/factchecks/2024/sep/09/social-media/authorities-rebut-claims-that-haitian-immigrants-a/";
const footageUrl =
  "https://politifact.com/factchecks/2024/sep/12/instagram-posts/arrest-of-a-canton-ohio-woman-unrelated-to-baseles/";

// This teaching example replays published reporting. The source is an abridged excerpt.
type SampleCard = {
  code: string;
  label: string;
  kind: string;
  detail: string;
  note: string;
  date: string;
  place: string;
  parent?: string;
  edge?: string;
  cites?: string;
  url?: string;
  summary?: string;
  verdict?: string;
  stance?: string;
};
export const records: Record<string, SampleCard> = {
  debate: {
    place: "Philadelphia, PA",
    code: "S1",
    label: "Debate (abridged)",
    kind: "Source",
    date: "10 Sep 2024",
    url: transcript,
    summary: "US presidential debate",
    detail: debate.text,
    note: "Donald Trump repeated a baseless rumour at the US presidential debate.",
  },
  main: {
    verdict: "Refuted",
    place: "Springfield, OH",
    date: "Unknown date",
    code: "C1",
    label: "Main claim",
    kind: "Main claim",
    parent: "debate",
    edge: "states",
    detail: "Claim that newcomers ate residents’ pets in Springfield, Ohio",
    note: "The allegation is baseless. The speaker named dogs and cats. Each allegation needs evidence.",
  },
  dogs: {
    stance: "insufficient",
    place: "Springfield, OH",
    date: "Unknown date",
    code: "C2",
    label: "Dogs",
    kind: "Subclaim",
    parent: "main",
    edge: "includes",
    detail: "they're eating the dogs",
    note: "The speaker gave no verifiable case involving a dog.",
  },
  cats: {
    stance: "contextualizes",
    place: "Springfield, OH",
    date: "Unknown date",
    code: "C3",
    label: "Cats",
    kind: "Subclaim",
    parent: "main",
    edge: "includes",
    detail: "they're eating the cats",
    note: "A video circulated as evidence about a cat. Where was it filmed?",
  },
  question: {
    place: "Springfield, OH",
    date: "Unknown date",
    code: "Q1",
    label: "Question",
    kind: "Question",
    parent: "dogs",
    edge: "raises",
    detail: "Did Springfield receive credible reports?",
    note: "PolitiFact checked the city’s response and the local police account.",
  },
  lookup: {
    code: "Q2",
    label: "Example search",
    kind: "Search",
    parent: "question",
    edge: "triggers",
    place: "Springfield, OH",
    date: "Unknown date",
    detail: "Springfield city and police statements",
    note: "Follows up on the question about credible reports. Both statements appear in the same PolitiFact article.",
  },
  city: {
    stance: "insufficient",
    place: "Springfield, OH",
    code: "E1",
    label: "City",
    kind: "Evidence",
    parent: "lookup",
    edge: "returns",
    date: "9 Sep 2024",
    url: reports,
    detail: "No credible reports of harm to pets",
    note: "A Springfield spokesperson told PolitiFact the city had received no credible reports of such harm.",
  },
  police: {
    stance: "insufficient",
    place: "Springfield, OH",
    code: "E2",
    label: "Police",
    kind: "Evidence",
    parent: "lookup",
    edge: "returns",
    date: "9 Sep 2024",
    url: reports,
    detail: "No reports of stolen pets being eaten",
    note: "PolitiFact cites what police told the local newspaper. Both accounts concern reports, not every possible incident.",
  },
  article: {
    stance: "contextualizes",
    place: "Canton, OH",
    code: "D1",
    label: "Article",
    kind: "Fact-check",
    parent: "cats",
    edge: "checked by",
    date: "12 Sep 2024",
    url: footageUrl,
    cites: "video",
    detail: "PolitiFact traced the arrest video to another city",
    note: "The footage circulated alongside the rumour. The debate statement does not cite it.",
  },
  footage: {
    code: "Q3",
    label: "Example search",
    kind: "Search",
    parent: "article",
    edge: "triggers",
    place: "Canton, OH",
    date: "Unknown date",
    detail: "Canton police video",
    note: "Follows up on the location named in the fact-check. The article links the footage to Canton.",
  },
  video: {
    stance: "contradicts",
    place: "Canton, OH",
    date: "26 Aug 2024",
    code: "E3",
    label: "Video",
    kind: "Evidence",
    parent: "footage",
    edge: "returns",
    url: footageUrl,
    detail: "Police footage from Canton, Ohio",
    note: "The arrest took place in Canton. The video cannot establish what happened in Springfield.",
  },
};

// Edges are identified by the child on each drawn link. The source and both
// subclaims converge on the main claim in the final step.
export function returnSteps(items = records) {
  const layers: string[][] = [];
  const depths = new Map<string, number>();
  function depth(id: string): number {
    const item = items[id];
    if (!item.parent || item.kind === "Main claim") return 0;
    if (!depths.has(id)) depths.set(id, depth(item.parent) + 1);
    return depths.get(id)!;
  }
  for (const id of Object.keys(items)) {
    const d = depth(id);
    if (d) (layers[d - 1] ??= []).push(id);
  }
  for (const [id, item] of Object.entries(items))
    if (item.kind === "Main claim" && item.parent) (layers[0] ??= []).push(id);
  return layers.reverse();
}

export const updates = [
  {
    text: "I’ll start with the debate transcript. It shows what Donald Trump said in Philadelphia, though the claim is about Springfield, Ohio.",
    refs: ["debate"],
  },
  {
    text: "He mentions dogs and cats. I’ll check each claim separately.",
    refs: ["main"],
  },
  {
    text: "For dogs, I’ll look for a verifiable incident. Did the city receive any credible reports?",
    refs: ["dogs", "question", "lookup"],
  },
  {
    text: "The city found no credible reports of harm to pets, and police reported none either. PolitiFact covers both in one article.",
    refs: ["city", "police"],
  },
  {
    text: "For cats, I’ll check where the arrest video was filmed. It circulated alongside the rumour, though Trump didn’t cite it.",
    refs: ["cats"],
  },
  {
    text: "The fact-check names Canton. I’ll check that location against the police footage.",
    refs: ["article", "footage"],
  },
  {
    text: "The footage shows Canton, not Springfield, so it doesn’t support the claim.",
    refs: ["video"],
  },
];
const inverse: Record<string, string> = {
  states: "stated in",
  includes: "part of",
  raises: "raised by",
  "checked by": "checks",
  triggers: "triggered by",
  returns: "returned by",
  cites: "cited by",
};
export const relations: Record<
  string,
  { predicate: string; to: string; reverse?: boolean }[]
> = Object.fromEntries(Object.keys(records).map((id) => [id, []]));
function link(from: string, predicate: string, to: string) {
  relations[from].push({ predicate, to });
  relations[to].push({
    predicate: inverse[predicate],
    to: from,
    reverse: true,
  });
}
for (const [id, item] of Object.entries(records)) {
  if (item.parent) link(item.parent, item.edge!, id);
  if (item.cites) link(id, "cites", item.cites);
}
