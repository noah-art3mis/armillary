// Replay explicit decisions first so restoring a parent respects later child decisions.
export function inactiveDecisions(events) {
  const inactive = new Map();
  for (const e of events) {
    if (e.action !== "set_finding") continue;
    if (e.state === "active") inactive.delete(e.target);
    else inactive.set(e.target, e);
  }
  for (const e of events) {
    if (
      (e.action === "refine_claim" && inactive.has(e.parent)) ||
      (e.action === "assess" && inactive.has(e.claim))
    )
      inactive.set(e.id, inactive.get(e.parent ?? e.claim));
  }
  return inactive;
}
