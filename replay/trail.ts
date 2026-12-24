import { colourPaths } from "../prototype/colour-paths.ts";
import type { ReplayEdge } from "./archive.ts";
import type { ReplayRecord } from "./layout.ts";

type Hop = { id: string; type: "cites" | "led_to" };
type Card = Omit<ReplayRecord, "edge"> & {
  edge: "" | Hop["type"];
  sources?: string[];
  target?: string;
  quotes?: string[];
  via?: Hop[];
  leads?: Hop[];
  edgeStance?: string;
};

// The notebook keeps each observation. The map gives each publication one card.
export function trail(
  records: Record<string, ReplayRecord>,
  edges: readonly ReplayEdge[],
  finished: boolean,
) {
  const cards: Record<string, Card> = {};
  const focus = new Map<string, string>();
  const urls = new Map<string, string>();
  const keep = new Set(["claim"]);
  const incoming = new Map<string, Map<string, Hop["type"]>>();
  for (const [id, item] of Object.entries(records)) {
    if (id === "claim" || item.kind === "Finding" || item.kind === "Subclaim") {
      cards[id] = {
        ...item,
        parent:
          id === "claim"
            ? undefined
            : cards[item.parent ?? ""]?.kind === "Subclaim"
              ? item.parent
              : "claim",
        sources: [],
        target:
          cards[item.parent ?? ""]?.kind === "Subclaim"
            ? item.parent
            : undefined,
      };
      keep.add(id);
    } else if (item.url && item.kind !== "Action") {
      const key = urls.get(item.url) ?? id;
      urls.set(item.url, key);
      focus.set(id, key);
      cards[key] ??= {
        ...item,
        parent: "claim",
        edge: "",
        quotes: [],
        via: [],
        leads: [],
      };
      if (id.startsWith("citation-")) {
        const fact = "fact-" + id.split("-")[1];
        cards[key].quotes!.push(id);
        keep.add(key);
        const sources = cards[fact].sources!;
        if (!sources.includes(key)) sources.push(key);
        if (sources.length === 1) cards[fact].parent = key;
      }
    }
  }
  for (const card of Object.values(cards)) {
    for (const premise of card.premises ?? []) {
      const source = focus.get(premise);
      if (source && !card.sources!.includes(source)) card.sources!.push(source);
    }
  }
  for (const edge of edges) {
    if (edge.type !== "cites" && edge.type !== "led_to") continue;
    const from = focus.get(edge.from),
      to = focus.get(edge.to);
    if (!from || !to || from === to) continue;
    const parents = incoming.get(to) ?? new Map<string, Hop["type"]>();
    incoming.set(to, parents);
    if (!parents.has(from) || edge.type === "cites")
      parents.set(from, edge.type);
  }
  for (const [to, parents] of incoming) {
    for (const [from, type] of parents) {
      cards[to].via!.push({ id: from, type });
      cards[from].leads!.push({ id: to, type });
      // Only one discovery parent controls placement. Keep cross-links in the drawer.
      if (cards[to].parent !== "claim") continue;
      let ancestor: string | undefined = from;
      while (ancestor && ancestor !== to) ancestor = cards[ancestor].parent;
      if (!ancestor) {
        cards[to].parent = from;
        cards[to].edge = type;
      }
    }
  }
  if (finished && Object.values(cards).some((c) => c.quotes?.length)) {
    const pending = [...keep];
    while (pending.length) {
      for (const parent of incoming.get(pending.pop()!)?.keys() ?? []) {
        if (keep.has(parent)) continue;
        keep.add(parent);
        pending.push(parent);
      }
    }
    for (const id of Object.keys(cards)) if (!keep.has(id)) delete cards[id];
  }
  // Keep each source trail together even when one agent thread found several leads.
  for (const [id, card] of Object.entries(cards)) {
    if (id === "claim") continue;
    let root = id;
    while (cards[root].parent !== "claim") root = cards[root].parent!;
    card.thread = root;
  }
  colourPaths(cards, "claim", (card: Card) => [card.target, ...card.sources!]);
  return { cards, focus };
}
