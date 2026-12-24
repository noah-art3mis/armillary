import type { InvestigationEvent } from "../domain/events.ts";
import { snapshot } from "./validate-archive.ts";
import { format } from "./archive-schema.ts";

export function archive(state: { events: InvestigationEvent[] }) {
  const groups = new Map<string, number>();
  const events = state.events.map((e) => {
    if (e.type !== "source" || !e.fromCase) return e;
    if (!groups.has(e.fromCase)) groups.set(e.fromCase, groups.size + 1);
    return { ...e, sourceGroup: groups.get(e.fromCase) };
  });
  return JSON.stringify(snapshot({ ...state, events, format }), null, 2);
}

export function openArchive(value: string) {
  return { ...snapshot(JSON.parse(value)), id: "archive", readOnly: true };
}
