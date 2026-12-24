import type { InvestigationEvent as Event } from "./events.ts";
export type Turn =
  | { kind: "investigate" }
  | { kind: "classify" | "answer"; message: Event<"message"> };
const investigatorNote = (e: Event) =>
  e?.type === "note" && e.actor === "investigator";
export const investigatorUpdate = (e: Event) =>
  investigatorNote(e) && e.title === "Investigator";

// Reconstruct the same turn for the tool gate, the model and saved history.
// Classification is FIFO. Overlapping questions share the latest answer target.
export function dialogue(events: Event[]): {
  conversation: Set<string>;
  investigation: Event[];
  turn: Turn;
  steering: boolean;
} {
  const conversation = new Set<string>(),
    investigation = [];
  let reported = false,
    pending,
    lastUser;
  let turn: Turn = { kind: "investigate" };
  for (const e of events) {
    if (e.actor === "user") {
      lastUser = e;
      if (e.type === "message") {
        if (e.id) conversation.add(e.id);
        if (!e.intent) pending ??= e;
        turn =
          e.intent === "question" && !e.duringRun
            ? { kind: "answer", message: e }
            : { kind: "investigate" };
        continue;
      }
      turn = { kind: "investigate" };
    }
    const note = investigatorNote(e);
    if (note && conversation.has(e.parent!)) {
      if (e.id) conversation.add(e.id);
      if (turn.kind === "answer" && e.parent === turn.message.id)
        turn = { kind: "investigate" };
      continue;
    }
    // Historical sessions could write an entire second investigation in chat.
    if (turn.kind === "answer") {
      const chatNote = investigatorUpdate(e);
      if (chatNote || (reported && ["question", "report"].includes(e.type)))
        if (e.id) conversation.add(e.id);
      if (chatNote || reported) continue;
    }
    investigation.push(e);
    if (e.type === "report") reported = true;
  }
  return {
    conversation,
    investigation,
    turn: pending ? { kind: "classify", message: pending } : turn,
    steering: lastUser?.type !== "message" || Boolean(lastUser.duringRun),
  };
}
