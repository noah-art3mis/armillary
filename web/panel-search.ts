import { investigatorUpdate } from "../domain/conversation.ts";
import type { EventKind, InvestigationEvent } from "../domain/events.ts";
import { emptyTurn } from "../projections/graph.ts";
import {
  eventTitle,
  housekeeping,
  eventLabel,
  label,
  qualifier,
  number,
} from "./events.js";

export type Cards = Record<string, { groupName: string; indexStatus?: string }>;
export type Translate = (text: string) => string;
export type Match = {
  type: EventKind;
  id: string;
  title: string;
  kind: string;
  code: string;
  status?: string;
  detail?: string;
  update: boolean;
};

const typeOrder: EventKind[] = [
  "report",
  "claim",
  "question",
  "finding",
  "gap",
  "assertion",
  "source",
  "observation",
  "passage",
  "lead",
  "note",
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
    const kind =
      order === "log"
        ? eventLabel(event, t)
        : (card?.groupName ?? t(label(event)));
    const detail = qualifier(event);
    const status =
      order === "log" ? undefined : detail ? t(detail) : card?.indexStatus;
    const code = "#" + number(i + 1);
    if (term) {
      const fields = [
        title,
        kind,
        status ?? card?.indexStatus,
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
      type: event.type,
      id: event.id,
      update,
      title,
      kind,
      code,
      status,
      detail: event.quote || event.detail || event.url,
    });
  }
  if (order !== "type") return { matches, total, sections: [] };
  const groups = Map.groupBy(matches, (item) => item.type);
  const types = new Set([...typeOrder, ...groups.keys()]);
  const sections = [];
  for (const type of types) {
    const items = groups.get(type);
    if (items) sections.push({ type, name: items[0].kind, items });
  }
  return { total, sections, matches: sections.flatMap(({ items }) => items) };
}
