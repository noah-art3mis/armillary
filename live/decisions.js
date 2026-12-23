import { PublicError } from "../domain/rejection.js";
import { z } from "zod";
import { url } from "./report.js";

export const routes = {
  submitted: "decompose",
  lead: "trace-origin",
  fact_check: "follow-citations",
  citation: "follow-citations",
  media: "verify-media",
  blocked: "recover-source",
  overlap: "check-independence",
  sequence: "reconstruct",
  alternative: "challenge",
  draft: "audit",
  ready: "report",
  leave: null,
  finish: null,
};
const text = z.string().trim().min(1);
export const decisionFields = {
  scope: z
    .object({
      restatement: text,
      time: text.nullable(),
      place: text.nullable(),
      claims: z.array(text).nonempty(),
    })
    .optional()
    .describe(
      "Required only on submitted. Restate the original, preserve stated time and place or use null, and list independently checkable propositions.",
    ),
  event: z.enum(Object.keys(routes)),
  thread: text.describe("Target thread name, reused across calls"),
  decision: z.enum([
    "open",
    "continue",
    "switch",
    "defer",
    "abandon",
    "reopen",
  ]),
  trigger: z
    .union([z.literal("claim"), url])
    .describe("claim or the public document URL that triggered this decision"),
  citedBy: url
    .optional()
    .describe(
      "Previously recorded document explicitly citing this URL. Omit for search leads.",
    ),
  reason: text.describe("Short public reason for this action"),
  previous: text
    .nullable()
    .describe(
      "Observed result or gap of the outgoing skill, null when none active",
    ),
};
export const decisionSchema = z.object(decisionFields);
export function transition(state, step) {
  const { event, thread, decision, previous } = step;
  const { active, threads } = state;
  if (state.finished) throw new PublicError("Already finished");
  if (!threads.size && event !== "submitted")
    throw new PublicError("Begin with submitted");
  if (threads.size && event === "submitted")
    throw new PublicError("Source already submitted");
  if (Boolean(active) !== Boolean(previous))
    throw new PublicError(
      active ? "Record previous outcome" : "Use null for previous",
    );
  if (event === "fact_check" && step.trigger === "claim")
    throw new PublicError("Identify the check URL");
  if (
    step.citedBy &&
    (!state.documents.has(step.citedBy) ||
      step.trigger === "claim" ||
      step.citedBy === step.trigger)
  )
    throw new PublicError(
      "Use an earlier citing document and a distinct target URL",
    );
  const leaving = decision === "defer" || decision === "abandon";
  if (leaving !== (event === "leave"))
    throw new PublicError("Use leave only with defer or abandon");
  if (
    decision === "open"
      ? threads.has(thread)
      : decision === "switch"
        ? threads.get(thread) !== "available"
        : decision === "reopen"
          ? !["defer", "abandon"].includes(threads.get(thread))
          : thread !== active?.thread
  )
    throw new PublicError(
      "Invalid thread decision. " + JSON.stringify(Object.fromEntries(threads)),
    );
  if (event === "draft" && active?.event !== "alternative")
    throw new PublicError("Challenge the current findings before audit");
  if (event === "ready" && active?.event !== "draft")
    throw new PublicError("Audit the challenged findings before reporting");
  if (
    event === "finish" &&
    (active?.event !== "ready" || decision !== "continue")
  )
    throw new PublicError("Finish the active report");
  if (step.trigger !== "claim") state.documents.add(step.trigger);
  if (active) threads.set(active.thread, "available");
  state.finished = event === "finish";
  state.active = routes[event] ? step : null;
  threads.set(
    thread,
    leaving ? decision : state.finished ? "finished" : "active",
  );
}
export function initial() {
  return {
    active: null,
    threads: new Map(),
    documents: new Set(),
    finished: false,
  };
}
export function setThread(state, { thread, state: status }) {
  if (status === "closed") {
    if (state.active?.thread === thread) state.active = null;
    if (state.threads.has(thread)) state.threads.set(thread, "abandon");
  } else if (["abandon", "defer"].includes(state.threads.get(thread)))
    state.threads.set(thread, "available");
}
export function trace(events) {
  const state = initial(),
    activations = [];
  for (const [index, e] of events.entries()) {
    const active = activations.at(-1);
    if (e.type === "web" && state.active) active.webCalls++;
    if (e.type === "working" && e.threadChange) {
      if (
        state.active?.thread === e.threadChange.thread &&
        e.threadChange.state === "closed"
      ) {
        active.outcome = e.threadChange.reason;
        active.elapsedMs =
          Date.parse(e.at) - Date.parse(events[active.index].at);
      }
      setThread(state, e.threadChange);
    }
    if (e.type !== "skill") continue;
    if (state.active) {
      active.outcome = e.previous;
      active.elapsedMs = Date.parse(e.at) - Date.parse(events[active.index].at);
    }
    transition(state, e);
    if (state.active)
      activations.push({
        index,
        skill: routes[e.event],
        thread: e.thread,
        trigger: e.trigger,
        outcome: null,
        webCalls: 0,
        elapsedMs: null,
      });
  }
  return { activations, finished: state.finished };
}
export function describe(step) {
  return [
    step.decision,
    step.thread,
    routes[step.event] ?? step.event,
    step.reason,
    step.trigger,
    step.previous && "Previous: " + step.previous,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function requireScope(step) {
  if ((step.event === "submitted") !== Boolean(step.scope))
    throw new PublicError(
      "Supply the claim scope only on submitted, before research",
    );
}
