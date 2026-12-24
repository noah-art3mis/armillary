import type { InvestigationEvent as Event } from "./events.ts";
import { assessHistory } from "./dependencies.ts";
import { dialogue } from "./conversation.ts";
export function partition(events: Event[]) {
  const { conversation, investigation } = dialogue(events);
  return { conversation, investigation, ...assessHistory(investigation) };
}
export function reconcileHistory(events: Event[]) {
  const { stale, verdict } = partition(events);
  for (const e of stale) e.status = "outdated";
  return verdict;
}

export function completion(events: Event[]) {
  return partition(events).verdict ? "done" : "incomplete";
}

// Project pre-existing rejected calls without changing saved IDs or original files.
export function restoreHistory<T extends { events: Event[]; status?: string }>(
  state: T,
): T {
  const rejected = new Set();
  for (const e of state.events) {
    if (
      e.type === "gap" &&
      e.actor === "reader" &&
      /^Unable to complete (record|classify|quote|read|search|prior)$/.test(
        e.title,
      )
    ) {
      Object.assign(e, { type: "execution" });
    }
    if (e.type === "execution") rejected.add(e.id);
    if (e.type === "report" && e.links?.some((id) => rejected.has(id))) {
      Object.assign(e, { type: "execution" });
      e.title = "Report cited a rejected action";
      rejected.add(e.id);
    }
  }
  const verdict = reconcileHistory(state.events);
  if (state.status === "done" && !verdict) state.status = "incomplete";
  return state;
}
