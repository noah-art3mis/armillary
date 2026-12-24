import { investigatorUpdate } from "../domain/conversation.ts";
import type { InvestigationEvent } from "../domain/events.ts";
import { emptyTurn } from "../projections/graph.ts";
import { eventTitle, housekeeping, label, number } from "./events.ts";

export type Cards = Record<string, { groupName: string; indexStatus?: string }>;
export type Translate = (text: string) => string;
export type Match = {
  id: string;
  title: string;
  kind: string;
  code: string;
  status?: string;
  detail?: string;
  update: boolean;
};

const typeOrder = [
  "Verdict",
  "Claim",
  "Question",
  "Finding",
  "Context",
  "Open question",
  "Assertion",
  "Source",
  "Observation",
  "Passage",
  "Leads",
];

export const fold = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function search(
  events: InvestigationEvent[],
  cards: Cards,
  t: Translate,
  order: "type" | "log",
  term: string,
) {
  const matches: Match[] = [];
  let total = 0;
  for (const [i, event] of events.entries()) {
    if (emptyTurn(event) || housekeeping(event)) continue;
    const card = cards[event.id];
    if (order !== "log" && !card && event.type !== "observation") continue;
    total++;
    const update = investigatorUpdate(event);
    const title = update && event.detail ? event.detail : eventTitle(event, t);
    const kind = order !== "log" && card ? card.groupName : t(label(event));
    const code = "#" + number(i + 1);
    if (term) {
      const fields = [
        title,
        kind,
        card?.indexStatus,
        event.id,
        code,
        event.detail,
        event.quote,
        ...Object.values(event.roles ?? {}),
        event.url,
        event.query,
        ...(event.results ?? []).flatMap((r) => [r.title, r.url]),
      ];
      if (!fold(fields.join(" ")).includes(term)) continue;
    }
    matches.push({
      id: event.id,
      update,
      title,
      kind,
      code,
      status: order === "log" ? undefined : card?.indexStatus,
      detail: event.quote || event.detail || event.url,
    });
  }
  if (order !== "type") return { matches, total, sections: [] };
  const groups = Map.groupBy(matches, (item) => item.kind);
  const names = new Set([...typeOrder.map(t), ...groups.keys()]);
  const sections = [];
  for (const name of names) {
    const items = groups.get(name);
    if (items) sections.push({ name, items });
  }
  return { total, sections, matches: sections.flatMap(({ items }) => items) };
}
