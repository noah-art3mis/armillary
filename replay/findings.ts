import type { Finding } from "./archive.ts";

type Retirement = Extract<Finding, { action: "set_finding" }>;

// Replay explicit decisions first so restoring a parent respects later child decisions.
export function inactiveDecisions(events: readonly Finding[]) {
  const inactive = new Map<string, Retirement>();
  for (const e of events) {
    if (e.action !== "set_finding") continue;
    if (e.state === "active") inactive.delete(e.target);
    else inactive.set(e.target, e);
  }
  for (const e of events) {
    if (e.action === "set_finding") continue;
    const retirement = inactive.get(
      e.action === "refine_claim" ? e.parent : e.claim,
    );
    if (retirement) inactive.set(e.id, retirement);
  }
  return inactive;
}
