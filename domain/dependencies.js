// A report can be the place a follow-up starts. Superseding its verdict
// does not invalidate that work. A failed read explains its own gap.
export function dependsOnParent(event, parent) {
  if (parent?.type === "report" && parent.status === "outdated") return false;
  return !(
    event.type === "gap" && ["failed", "interrupted"].includes(parent?.status)
  );
}

export function active(event) {
  return (
    event &&
    !["stopped", "outdated", "pending", "failed", "interrupted"].includes(
      event.status,
    )
  );
}

export function dependsOnMissing(target, role) {
  return (
    active(target) &&
    ((target.type === "assertion" && target.missing.includes(role)) ||
      (target.type === "question" &&
        target.scopes?.some((s) => s.missing.includes(role))))
  );
}
export function validCheck(target, { role, scope }) {
  if (!dependsOnMissing(target, role)) return false;
  if (target.type === "assertion") return scope === undefined;
  if (scope === undefined) return target.scopes.length === 1;
  return (
    Number.isInteger(scope) && target.scopes[scope]?.missing.includes(role)
  );
}
export function checksOrResolves(event, has) {
  return event.checks?.some((c) => has(c.target)) || event.resolves?.some(has);
}

// Stopping a thread and excluding historical sources follow every edge.
// Corrections follow only evidence dependencies, including explicit citations.
export function reachable(events, roots, parentDependency = () => true) {
  const ids = new Set(roots);
  const seen = new Map();
  const has = (id) => ids.has(id);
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
export function assessHistory(events, beforeAppend) {
  const seen = new Map(),
    unavailable = new Set(),
    stale = new Set(),
    current = [],
    gaps = new Map(),
    obligations = [],
    reports = [];
  let lastChange = -1,
    lastComparison = -1;
  const index = { byId: seen, gaps, obligations };
  const blocked = (id) => id !== undefined && unavailable.has(id);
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
          scope === undefined && seen.get(target)?.scopes?.length > 1,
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
