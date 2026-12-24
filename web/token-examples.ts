import type { InvestigationEvent } from "../domain/events.ts";
import { element as $ } from "./elements.ts";
import type { createInspector } from "./inspector.ts";
import type { EventKind } from "../domain/events.ts";
import { graphCard } from "../prototype/graph.js";
import { mapEvents, number } from "./events.ts";
import { icon } from "./icons.ts";
import { renderLog } from "./journal-view.ts";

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
const examples = samples.map(([type, title, fields]) => ({
  id: type,
  type,
  title,
  parent: type === "claim" ? undefined : "claim",
  ...fields,
})) as InvestigationEvent[];

export function tokenExamples(
  section: (title: string, cls: string) => HTMLElement,
  renderInspector: RenderInspector,
) {
  const group = section("Investigation cards", "token-examples");
  const records = mapEvents(examples, new Set(["claim", "question"]));
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby", "sample-title");
  const close = document.createElement("button");
  close.className = "close";
  close.setAttribute("aria-label", "Close example");
  close.onclick = () => dialog.close();
  const body = document.createElement("div");
  body.className = "token-inspector";
  dialog.append(close, body);
  const open = (id: string) => {
    const event = examples.find((e) => e.id === id)!;
    renderInspector(
      body,
      event,
      records[id].code,
      examples.find((e) => e.id === event.parent),
    ).title.id = "sample-title";
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  const grid = document.createElement("div");
  grid.className = "map";
  const layouts = document.createElement("div");
  layouts.className = "graph-controls";
  const pair = document
    .querySelector("#example [data-layout]")!
    .parentElement!.cloneNode(true) as HTMLElement;
  const buttons = pair.querySelectorAll<HTMLElement>(":scope > *");
  function select(view: string) {
    grid.dataset.view = view;
    for (const button of buttons)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.layout === view),
      );
  }
  for (const button of buttons)
    button.onclick = () => select(button.dataset.layout!);
  select("Pyramid");
  layouts.append(pair);

  for (const e of examples) {
    const card = graphCard(records[e.id]);
    card.dataset.type = e.type;
    card.onclick = () => open(e.id);
    grid.append(card);
  }
  group.append(layouts, grid, dialog);
  const timeline = section("Investigation log", "token-timeline");
  const log = document.createElement("div");
  log.className = "token-log";
  timeline.append(log);
  function chip(id: string, text?: string) {
    const item = records[id];
    const button = document.createElement("button");
    button.className = text ? "chip" : "chip citation";
    button.dataset.number = item.code;
    button.innerHTML = item.icon();
    button.append(text || item.code);
    button.onclick = () => open(id);
    return button;
  }
  renderLog(
    log,
    {
      id: "sample",
      events: examples.filter((e) =>
        ["question", "search", "finding", "report"].includes(e.id),
      ),
      status: "done",
    },
    { chip, citation: chip, openReport: () => open("report") },
  );
}

export function buttonExamples(
  controls: HTMLElement,
  sample: (tag: "button", label: string, style: string) => HTMLButtonElement,
  samples: { compactPrimary: HTMLButtonElement; report: HTMLButtonElement },
) {
  function row(label: string, ...buttons: HTMLElement[]) {
    const line = document.createElement("div"),
      name = document.createElement("code");
    name.textContent = label;
    line.append(name, ...buttons);
    controls.append(line);
  }
  function action(label: string, kind: string, style: string) {
    const button = sample("button", label, style);
    if (kind) button.insertAdjacentHTML("afterbegin", icon(kind));
    return button;
  }
  row(
    "Primary",
    action("Submit", "instruction", "control primary"),
    samples.compactPrimary,
    samples.report,
  );
  row(
    "With icon",
    action("Time and place", "time", "control"),
    action("Add files", "attach", "control"),
    action("Budget", "budget", "control"),
  );
  function example(id: string) {
    const copy = $(id).cloneNode(true) as HTMLButtonElement;
    for (const attr of [
      "id",
      "aria-controls",
      "popovertarget",
      "aria-haspopup",
      "hidden",
    ])
      copy.removeAttribute(attr);
    copy.type = "button";
    return copy;
  }
  const quiet = example("notes-toggle");
  quiet.setAttribute("aria-expanded", "false");
  const expanded = example("notes-toggle");
  expanded.setAttribute("aria-expanded", "true");
  for (const b of [quiet, expanded])
    b.onclick = () =>
      b.setAttribute(
        "aria-expanded",
        String(b.getAttribute("aria-expanded") !== "true"),
      );
  row("Quiet", quiet, expanded, example("branches-toggle"));
  const close = sample("button", "", "close");
  close.setAttribute("aria-label", "Close");
  const more = example("more");
  more.className = "token-more";
  row("Icon only", more, close);
  const zoom = document.createElement("div");
  zoom.className = "zoom-tools token-zoom";
  zoom.append(example("zoom-out"), example("zoom-in"));
  row("Zoom", zoom);
  const menu = document.createElement("div");
  menu.className = "token-menu";
  menu.append(
    example("settings-toggle"),
    example("save"),
    example("menu-library"),
  );
  row("Menu", menu);
  row("Report", example("dismiss-report"), example("copy-report"));
  row(
    "Citation",
    ...["source", "passage", "finding", "search"].map((type, i) =>
      action(number(i + 1), type, "chip citation"),
    ),
  );
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "View errors";
  details.append(summary, "Unavailable");
  row("Disclosure", details);
}
