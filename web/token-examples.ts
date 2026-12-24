import type { InvestigationEvent } from "../domain/events.ts";
import type { createInspector } from "./inspector.ts";
import type { EventKind } from "../domain/events.ts";

export type RenderInspector = ReturnType<
  typeof createInspector
>["renderInspector"];
type Example = {
  [K in EventKind]: [
    type: K,
    title: string,
    fields?: Partial<Omit<InvestigationEvent<K>, "type" | "title">>,
  ];
}[EventKind];

const samples: Example[] = [
  ["claim", "North Bay Airport closed to all flights."],
  ["question", "Did any flights leave on 12 May?"],
  [
    "search",
    "Check the departure board",
    {
      query: "North Bay cargo departures",
      cost: 0.007,
      actor: "reader",
      results: [
        {
          title: "Airport departure log",
          text: "Cargo flight NB24 departed at noon.",
        },
      ],
    },
  ],
  [
    "source",
    "Airport departure log",
    {
      detail:
        "| Flight | Status |\n|---|---|\n| NB24 | Departed at noon |\n| NB28 | Cancelled |",
    },
  ],
  [
    "passage",
    "Flight NB24",
    { quote: "Departed at noon", parent: "source", locator: "Cargo terminal" },
  ],
  [
    "observation",
    "NB24 departure",
    { quote: "Departed at noon", parent: "source" },
  ],
  [
    "assertion",
    "The log records a noon departure.",
    {
      parent: "observation",
      links: ["observation"],
      frame: "event",
      roles: { time: "noon" },
      missing: ["location"],
    },
  ],
  [
    "finding",
    "A cargo flight departed",
    {
      relation: "contradicts",
      links: ["assertion"],
      detail: "The log rules out a complete closure.",
    },
  ],
  [
    "finding",
    "Passenger service was suspended",
    { relation: "supports", id: "support" },
  ],
  [
    "finding",
    "The notice covered one terminal",
    { relation: "context", id: "context" },
  ],
  [
    "finding",
    "No arrival log was available",
    { relation: "insufficient", id: "insufficient" },
  ],
  ["lead", "Check the passenger schedule", { status: "open" }],
  ["gap", "When did passenger service resume?"],
  ["note", "Compare the notice with the flight log."],
  ["instruction", "Check the cargo terminal first."],
  ["message", "Did flights arrive?"],
  ["correction", "The notice was issued on 12 May."],
  ["stop", "Stop checking arrivals."],
  [
    "report",
    "North Bay Airport stayed open to cargo flights on 12 May",
    {
      links: ["finding"],
      detail: "**Refuted.** One departure rules out a complete closure.",
    },
  ],
  ["search", "Read the updated schedule", { id: "pending", status: "pending" }],
  [
    "search",
    "Check the archived notice",
    { id: "failed", status: "failed", detail: "The archive was unavailable." },
  ],
  [
    "source",
    "Passenger notice",
    {
      id: "notice",
      mime: "image/png",
      regions: [
        {
          location: "Gate notice",
          description: "",
          text: "Passenger terminal closed",
          uncertainty: "The date is obscured.",
        },
      ],
    },
  ],
  [
    "source",
    "Airport bulletin",
    {
      id: "bulletin",
      mime: "application/pdf",
      pages: ["Cargo flights continue.", "Passenger flights are suspended."],
    },
  ],
];
// Display fixtures omit stored metadata and deliberately include an unclassified report.
export const examples = samples.map(([type, title, fields]) => ({
  id: type,
  type,
  title,
  parent: type === "claim" ? undefined : "claim",
  ...fields,
})) as InvestigationEvent[];
