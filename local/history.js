export function completion(events) {
  return events.some(
    (e) =>
      e.type === "report" && e.status !== "stopped" && e.status !== "outdated",
  )
    ? "done"
    : "incomplete";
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
  return state;
}
