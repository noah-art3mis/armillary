import type { InvestigationEvent as Event } from "./events.ts";
import { assessHistory } from "./dependencies.ts";
// Keep the original event stream and numbering for replay. Older sessions
// sometimes recorded a second report underneath a conversational question.
export function partition(events: Event[]) {
  const conversation = new Set<string>(),
    investigation = [];
  let reported = false,
    answering = false;
  for (const e of events) {
    const message = e.actor === "user" && e.type === "message";
    if (e.actor === "user")
      answering = message && e.intent === "question" && !e.duringRun;
    const linkedAnswer =
      e.type === "note" &&
      e.actor === "investigator" &&
      conversation.has(e.parent);
    const separate = reported && answering;
    const chat =
      message ||
      linkedAnswer ||
      (separate && ["question", "report"].includes(e.type)) ||
      (answering &&
        e.type === "note" &&
        e.actor === "investigator" &&
        e.title === "Investigator");
    if (chat && e.id) conversation.add(e.id);
    if (linkedAnswer) answering = false;
    if (chat || separate) continue;
    investigation.push(e);
    // Later corrections cannot turn historical chat into investigation work.
    if (e.type === "report") reported = true;
  }
  return { conversation, investigation, ...assessHistory(investigation) };
}

export function followUp(events: Event[]) {
  const last = events.findLast((e) => e.actor === "user");
  if (last?.intent !== "question" || last.duringRun) return;
  if (
    !events.some(
      (e) =>
        e.parent === last.id && e.type === "note" && e.actor === "investigator",
    )
  )
    return last;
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
