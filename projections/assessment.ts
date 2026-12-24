import type { InvestigationEvent } from "../domain/events.ts";
import { partition } from "../domain/history.ts";
import { openLead } from "./graph.ts";

export function assessment(events: InvestigationEvent[]) {
  const history = partition(events);
  const { investigation, verdict, current: active, gaps } = history;
  const findings = active.filter((e) => e.type === "finding");

  const answered = new Set(
    findings
      .filter((e) => e.relation !== "insufficient" && e.relation !== "context")
      .map((e) => e.parent),
  );

  return {
    ...history,
    index: new Map(events.map((e) => [e.id, e])),
    findings,
    previous: investigation.filter((e) => e.type === "report" && e !== verdict),
    unresolved: active.filter(
      (e) =>
        (e.type === "gap" && gaps.has(e.id)) ||
        (e.type === "question" && !answered.has(e.id)),
    ),
    leads: active.filter(openLead),
  };
}
