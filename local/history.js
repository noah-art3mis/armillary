export function completion(events) {
  const latest = events.findLast(
    (e) =>
      e.review?.blocked ||
      e.failure === "review" ||
      (e.type === "report" && !["stopped", "outdated"].includes(e.status)),
  );
  return latest?.type === "report" ? "done" : "incomplete";
}

export function incompleteReason(events) {
  const failure = events.findLast(
    (e) =>
      e.type === "execution" ||
      e.failure ||
      e.review?.blocked ||
      ["failed", "interrupted"].includes(e.status),
  );
  if (failure?.review?.blocked || failure?.failure === "review")
    return "review";
  if (failure?.type === "execution") return "tool";
  return failure ? "access" : "missing-report";
}

// Project pre-existing rejected calls without changing saved IDs or original files.
export function restoreHistory(state) {
  const rejected = new Set(),
    inactive = new Set();
  for (const e of state.events) {
    if (
      e.type === "gap" &&
      e.actor === "reader" &&
      /^Unable to complete (record|classify|quote|read|search|prior)$/.test(
        e.title,
      )
    ) {
      e.type = "execution";
    }
    if (e.type === "execution") rejected.add(e.id);
    if (e.type === "report" && e.links?.some((id) => rejected.has(id))) {
      e.type = "execution";
      e.title = "Report cited a rejected action";
      rejected.add(e.id);
    }
    if (
      ["stopped", "outdated", "pending", "failed", "interrupted"].includes(
        e.status,
      )
    ) {
      inactive.add(e.id);
    } else if (
      inactive.has(e.parent) ||
      e.links?.some((id) => inactive.has(id))
    ) {
      inactive.add(e.id);
      if (e.type === "finding" || e.type === "report") e.status = "outdated";
    }
  }
  if (state.status === "done") state.status = completion(state.events);
  if (state.status === "incomplete")
    state.incompleteReason ??= incompleteReason(state.events);
  return state;
}
