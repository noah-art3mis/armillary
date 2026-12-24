import { snapshot } from "./validate-archive.js";
import { format } from "./archive-schema.js";

export function archive(state) {
  const groups = new Map();
  const events = state.events.map((e) => {
    if (e.type !== "source" || !e.fromCase) return e;
    if (!groups.has(e.fromCase)) groups.set(e.fromCase, groups.size + 1);
    return { ...e, sourceGroup: groups.get(e.fromCase) };
  });
  return JSON.stringify(snapshot({ ...state, events, format }), null, 2);
}

export function openArchive(value) {
  return { ...snapshot(JSON.parse(value)), id: "archive", readOnly: true };
}
