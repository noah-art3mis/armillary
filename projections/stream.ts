import type { InvestigationEvent } from "../domain/events.ts";
import type { Snapshot } from "./snapshot.ts";
// Source records can carry entire documents. References are scoped to one
// connection and always refer to the immediately preceding transmitted frame.
export function encode() {
  let previous = new Map<string, string>();
  return (state: Snapshot) => {
    const next = new Map<string, string>();
    const events = state.events.map((event) => {
      if (event.type !== "source" || !event.id) return event;
      const value = JSON.stringify(event);
      next.set(event.id, value);
      return previous.get(event.id) === value ? { sourceRef: event.id } : event;
    });
    previous = next;
    return JSON.stringify({ ...state, events });
  };
}
export function decode() {
  let previous = new Map<string, InvestigationEvent<"source">>();
  return (text: string): Snapshot => {
    const state: Omit<Snapshot, "events"> & {
      events: (InvestigationEvent | { sourceRef: string })[];
    } = JSON.parse(text);
    const events = state.events.map((event) =>
      "sourceRef" in event ? previous.get(event.sourceRef)! : event,
    );
    previous = new Map(
      events.filter((e) => e.type === "source").map((e) => [e.id, e]),
    );
    return { ...state, events };
  };
}
