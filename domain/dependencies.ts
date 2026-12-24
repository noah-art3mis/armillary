import type { InvestigationEvent as Event, Check } from "./events.ts";
// A report can be the place a follow-up starts. Superseding its verdict
// does not invalidate that work. A failed read explains its own gap.
export function dependsOnParent(event: { type?: string }, parent?: Event) {
  if (parent?.type === "report" && parent.status === "outdated") return false;
  return !(
    event.type === "gap" &&
    ["failed", "interrupted"].includes(parent?.status ?? "")
  );
}

export function active(event?: Event) {
  return (
    event &&
    !["stopped", "outdated", "pending", "failed", "interrupted"].includes(
      event.status ?? "",
    )
  );
}

export function dependsOnMissing(target: Event | undefined, role: string) {
  return (
    target &&
    active(target) &&
    ((target.type === "assertion" && target.missing.includes(role)) ||
      (target.type === "question" &&
        target.scopes?.some((s) => s.missing.includes(role))))
  );
}
export function validCheck(target: Event | undefined, { role, scope }: Check) {
  if (!target || !dependsOnMissing(target, role)) return false;
  if (target.type === "assertion") return scope === undefined;
  if (!target.scopes) return false;
  if (scope === undefined) return target.scopes.length === 1;
  return (
    Number.isInteger(scope) && target.scopes[scope]?.missing.includes(role)
  );
}
export function checksOrResolves(event: Event, has: (id: string) => boolean) {
  return event.checks?.some((c) => has(c.target)) || event.resolves?.some(has);
}

// Stopping a thread and excluding historical sources follow every edge.
// Corrections follow only evidence dependencies, including explicit citations.
export function reachable(
  events: Event[],
  roots: string[],
  parentDependency: typeof dependsOnParent = () => true,
) {
  const ids = new Set(roots);
  const seen = new Map<string | undefined, Event>();
  const has = (id?: string) => id !== undefined && ids.has(id);
  for (const e of events) {
    if (
      (has(e.parent) && parentDependency(e, seen.get(e.parent))) ||
      checksOrResolves(e, has) ||
      e.links?.some(has)
    )
      ids.add(e.id);
    seen.set(e.id, e);
  }
  return ids;
}

// Events only reference earlier entries. Derive validity in event order,
// retaining object identity for callers that display the original history.
export type HistoryIndex = {
  byId: Map<string | undefined, Event>;
  gaps: Map<string, Event<"gap">>;
  obligations: {
    question: Event<"question">;
    index: number;
    missing: string[];
  }[];
};
export function assessHistory(
  events: Event[],
  beforeAppend?: (index: HistoryIndex, e: Event) => void,
) {
  const seen = new Map<string | undefined, Event>(),
    unavailable = new Set(),
    stale = new Set<Event>(),
    current = [],
    gaps = new Map<string, Event<"gap">>(),
    obligations: HistoryIndex["obligations"] = [],
    reports = [];
  let lastChange = -1,
    lastComparison = -1;
  const index = { byId: seen, gaps, obligations };
  const blocked = (id?: string) => id !== undefined && unavailable.has(id);
  for (const e of events) {
    beforeAppend?.(index, e);
    const parent = seen.get(e.parent);
    seen.set(e.id, e);

    if (!active(e)) {
      unavailable.add(e.id);
      continue;
    }
    if (
      (blocked(e.parent) && dependsOnParent(e, parent)) ||
      checksOrResolves(e, blocked) ||
      e.checks?.some(
        ({ target, scope }) =>
          scope === undefined && (seen.get(target)?.scopes?.length ?? 0) > 1,
      ) ||
      e.links?.some(blocked)
    ) {
      unavailable.add(e.id);
      if (
        ["observation", "assertion", "gap", "finding", "report"].includes(
          e.type,
        )
      )
        stale.add(e);
      continue;
    }
    current.push(e);
    const position = current.length;
    if (e.type === "gap") gaps.set(e.id, e);
    for (const id of e.resolves ?? []) gaps.delete(id);
    if (e.material || e.resolves?.length) lastChange = position;
    if (e.type === "question")
      for (const [index, scope] of (e.scopes ?? []).entries()) {
        if (scope.frame !== "comparison" || !scope.missing.length) continue;
        obligations.push({ question: e, index, missing: scope.missing });
        lastComparison = position;
      }
    if (e.type === "report") reports.push({ event: e, position });
  }
  // Earlier reports cannot cite a later material change or check a new comparison.
  let verdict;
  for (const { event, position } of reports) {
    if (
      position < lastChange ||
      (position < lastComparison &&
        event.classification !== "Not Enough Evidence")
    )
      stale.add(event);
    else verdict = event;
  }
  return {
    current: current.filter((e) => !stale.has(e)),
    stale,
    ...index,
    verdict,
  };
}
