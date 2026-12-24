import type { InvestigationEvent, EventKind } from "../domain/events.ts";
const at = "2026-01-01";
const common = { at, title: "", parent: "claim" };
export const sample: { [K in EventKind]: InvestigationEvent<K> } = {
  claim: { at, title: "", type: "claim", id: "claim" },
  source: {
    ...common,
    type: "source",
    id: "source",
    origin: "web",
    capturedAt: at,
  },
  observation: {
    ...common,
    type: "observation",
    id: "observation",
    quote: "",
    locator: "",
    selector: { type: "TextQuoteSelector", exact: "" },
  },
  passage: { ...common, type: "passage", id: "passage", quote: "" },
  assertion: {
    ...common,
    type: "assertion",
    id: "assertion",
    frame: "",
    roles: {},
    missing: [],
    links: [],
  },
  note: { ...common, type: "note", id: "note" },
  search: { ...common, type: "search", id: "search", query: "" },
  finding: {
    ...common,
    type: "finding",
    id: "finding",
    links: [],
    relation: "supports",
  },
  gap: { ...common, type: "gap", id: "gap" },
  report: {
    ...common,
    type: "report",
    id: "report",
    links: [],
    classification: "Refuted",
  },
  lead: { ...common, type: "lead", id: "lead" },
  question: { ...common, type: "question", id: "question" },
  execution: { ...common, type: "execution", id: "execution" },
  instruction: { ...common, type: "instruction", id: "instruction" },
  message: { ...common, type: "message", id: "message" },
  correction: { ...common, type: "correction", id: "correction" },
  stop: { ...common, type: "stop", id: "stop" },
};
export const session = {
  id: "airport",
  status: "done" as const,
  provider: "airport",
  cost: 0,
  title: "Airport",
};
