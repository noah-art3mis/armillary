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
  ["claim", "The arrest video was filmed in Springfield, Ohio."],
  ["question", "Where was the video filmed?"],
  [
    "search",
    "Trace the footage",
    {
      query: "Springfield arrest video Canton PolitiFact",

      actor: "reader",
      results: [
        {
          title: "PolitiFact · 12 Sep 2024",
          text: "PolitiFact traced the arrest video to Canton, Ohio.",
        },
      ],
    },
  ],
  [
    "source",
    "PolitiFact · 12 Sep 2024",
    {
      detail:
        "| Location | Evidence |\n|---|---|\n| Canton | Arrest video |\n| Springfield | Social media claim |",
    },
  ],
  [
    "passage",
    "Location of the arrest",
    { quote: "Canton", parent: "source", locator: "Location column" },
  ],
  ["observation", "Canton, Ohio", { quote: "Canton", parent: "source" }],
  [
    "assertion",
    "The video shows an arrest in Canton.",
    {
      parent: "observation",
      links: ["observation"],
      frame: "event",
      roles: { location: "Canton" },
      missing: ["time"],
    },
  ],
  [
    "finding",
    "The arrest took place in Canton",
    {
      relation: "contradicts",
      links: ["assertion"],
      detail: "Canton and Springfield are different cities.",
    },
  ],
  [
    "finding",
    "The footage circulated with the Springfield claim",
    { relation: "context", id: "circulation" },
  ],
  [
    "finding",
    "The city received no credible reports",
    { relation: "context", id: "context" },
  ],
  [
    "finding",
    "The first upload remains unidentified",
    { relation: "insufficient", id: "insufficient" },
  ],
  ["lead", "Find the original upload", { status: "open" }],
  ["gap", "Who first linked the video to Springfield?"],
  ["note", "Compare the caption with the reporting."],
  ["instruction", "Check the location first."],
  ["message", "What did the city say?"],
  ["correction", "The arrest took place in Canton."],
  ["stop", "Stop tracing the upload."],
  [
    "report",
    "The arrest video was filmed in Canton, Ohio",
    {
      links: ["finding"],
      detail: "PolitiFact traced the video to Canton, refuting the Springfield caption.",
    },
  ],
  [
    "search",
    "Read the debate transcript",
    { id: "pending", status: "pending" },
  ],
  [
    "search",
    "Check the original post",
    { id: "failed", status: "failed", detail: "The archive was unavailable." },
  ],
  [
    "source",
    "Debate excerpt",
    {
      id: "notice",
      mime: "image/png",
      regions: [
        {
          location: "Transcript",
          description: "",
          text: "they're eating the cats",
          uncertainty: "The excerpt omits the speaker’s name.",
        },
      ],
    },
  ],
  [
    "source",
    "Springfield coverage",
    {
      id: "bulletin",
      mime: "application/pdf",
      pages: [
        "The city received no credible reports of harm to pets.",
        "Police reported no incidents of stolen pets being eaten.",
      ],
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
