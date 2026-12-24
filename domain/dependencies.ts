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

export function active(event?: Event): event is Event {
  return (
    !!event &&
    !["stopped", "outdated", "pending", "failed", "interrupted"].includes(
      event.status ?? "",
    )
  );
}

export function dependsOnMissing(target: Event | undefined, role: string) {
  return (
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

// Events only reference earlier entries. Derive validity in event order,
// retaining object identity for callers that display the original history.
export function assessHistory(events: Event[]) {
  const seen = new Map<string | undefined, Event>(),
    unavailable = new Set<string>(),
    stale = new Set<Event>(),
    current = [],
    gaps = new Map<string, Event<"gap">>(),
    obligations = [],
    reports = [];
  let lastChange = -1,
    lastComparison = -1;
  const blocked = (id: string | undefined) =>
    id !== undefined && unavailable.has(id);
  for (const e of events) {
    const parent = seen.get(e.parent);
    seen.set(e.id, e);

    if (!active(e as Event | undefined)) {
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
    gaps,
    obligations,
    verdict,
  };
}
