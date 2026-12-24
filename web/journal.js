import { partition } from "../domain/history.js";
import { emptyTurn } from "../projections/graph.js";
import { housekeeping, label, eventTitle } from "./events.js";
import { english } from "./language.js";

export function journal(events, view = partition(events)) {
  const entries = [],
    byId = new Map();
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
      if (event === errors.at(-1)) entries.push({ event, errors });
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
      const row = { event, sources: [], leads: [] };
      entries.push(row);
      byId.set(event.id, row);
    }
  }
  return entries;
}
export function logText(event, t = english) {
  const { type, title, actor, intent } = event;
  if (type === "claim" || type === "question") {
    const prefix = /^Claim to check:\s*(?=\S)/iu;
    const text = title.replace(prefix, "");
    if (text !== title) return { role: t("Claim to check"), text };
  }
  const role =
    actor === "user" && type !== "claim"
      ? t("You") + (intent ? " · " + t(label(event)) : "")
      : t(label(event));
  return { role, text: eventTitle(event, t) };
}
