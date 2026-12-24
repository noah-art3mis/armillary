import type { InvestigationEvent as Event, Failure } from "../domain/events.ts";
import { partition } from "../domain/history.ts";
import { emptyTurn } from "../projections/graph.ts";
import { english } from "./language.js";
import { housekeeping, eventTitle, eventLabel } from "./events.js";
export type Translate = (text: string) => string;
export type LogState = {
  id: string;
  events: Event[];
  status: string;
  failures?: Failure[];
};
export type ReportState = LogState & { title: string };
export type Entry = {
  event: Event;
  sources: Event<"source">[];
  leads: Event<"lead">[];
  errors?: Event<"execution">[];
};
export type Row = [string, string | number];
export function journal(events: Event[], view = partition(events)) {
  const entries: Entry[] = [],
    byId = new Map<string | undefined, Entry>();
  const { conversation, verdict } = view;
  const errors = events.filter((e) => e.type === "execution");
  for (const event of events) {
    if (
      event.type === "report" &&
      event !== verdict &&
      !conversation.has(event.id)
    )
      continue;
    if (event.type === "execution") {
      if (event === errors.at(-1))
        entries.push({ event, errors, sources: [], leads: [] });
      continue;
    }
    if (emptyTurn(event) || housekeeping(event)) continue;
    const parent = byId.get(event.parent);
    if (parent && event.type === "source" && parent.event.type === "note") {
      parent.sources.push(event);
      byId.set(event.id, parent);
    } else if (parent && event.type === "lead" && event.actor === "reader") {
      parent.leads.push(event);
    } else {
      const row: Entry = { event, sources: [], leads: [] };
      entries.push(row);
      byId.set(event.id, row);
    }
  }
  return entries;
}
export function logText(event: Event, t: Translate = english) {
  const { type, title, actor, intent } = event;
  if (type === "claim" || type === "question") {
    const prefix = /^Claim to check:\s*(?=\S)/iu;
    const text = title.replace(prefix, "");
    if (text !== title) return { role: t("Claim to check"), text };
  }
  const role =
    actor === "user" && type !== "claim"
      ? t("You") + (intent ? " · " + eventLabel(event, t) : "")
      : eventLabel(event, t);
  return { role, text: eventTitle(event, t) };
}
