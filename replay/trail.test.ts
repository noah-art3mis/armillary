import type { ReplayRecord } from "./layout.ts";
import type { ReplayEdge } from "./archive.ts";
const card: ReplayRecord = {
  code: "S",
  kind: "Source",
  kindName: "Source",
  label: "",
  summary: "",
  detail: "",
  date: "",
  place: "",
  edge: "",
  links: [],
};
import { test } from "vitest";
import assert from "node:assert/strict";
import { trail } from "./trail.ts";
test("trace a finding through a reference chain without showing repeated quotes or workflow events", () => {
  const doc = (name: string): ReplayRecord => ({
    ...card,
    url: "https://example.org/" + name,
    kind: "Evidence",
    summary: name,
  });
  const all: Record<string, ReplayRecord> = {
    claim: card,
    step: { ...card, kind: "Action" },
    search: { ...card, kind: "Search" },
    a: doc("a"),
    b: doc("b"),
    c: doc("c"),
    d: doc("unused"),
    "fact-0": { ...card, kind: "Finding", stance: "supports" },
    "citation-0-0": doc("c"),
    "citation-0-1": doc("c"),
  };
  const edges: ReplayEdge[] = [
    { from: "a", to: "b", type: "cites" },
    { from: "b", to: "c", type: "led_to" },
    { from: "c", to: "b", type: "cites" },
  ];
  const { cards, focus } = trail(all, edges, true);
  assert.deepEqual(Object.keys(cards), ["claim", "a", "b", "c", "fact-0"]);
  assert.equal(cards.c.thread, "a");
  assert.equal(cards["fact-0"].thread, "a");
  assert.equal(cards.b.parent, "a");
  assert.equal(cards.b.edge, "cites");
  assert.equal(cards.c.parent, "b");
  assert.equal(cards.c.edge, "led_to");
  assert.equal(cards["fact-0"].parent, "c");
  assert.equal(focus.get("citation-0-1"), "c");
  assert.deepEqual(cards.c.quotes, ["citation-0-0", "citation-0-1"]);
  assert.ok(all.step);
  assert.ok(trail(all, edges, false).cards.d);
});
import { presentation } from "./layout.ts";
import { graphData } from "./archive.ts";
test("opaque story identifiers yield to the article slug or publisher", () => {
  const events = [
    { type: "claim" as const, text: "Airport" },
    ...[
      "https://news.example.org/airport-still-open/6f61386c-ff7b-11ea-b555-4d71a9254f4b_story.html",
      "https://news.example.org/6f61386c-ff7b-11ea-b555-4d71a9254f4b_story.html",
    ].map((text) => ({ type: "web" as const, text, search: false })),
  ].map((e) => ({ ...e, at: "2026-01-01T00:00:00Z" }));
  const { records } = presentation(graphData(events), events);
  assert.match(records["web-0"].summary, /airport still open/i);
  assert.equal(records["web-1"].summary, "news.example.org");
});

test("only paths from active findings carry their stance to the source", () => {
  const doc = (id: string): ReplayRecord => ({
    ...card,
    kind: "Evidence",
    url: "https://example.org/" + id,
  });
  const records: Record<string, ReplayRecord> = {
    claim: card,
    a: doc("a"),
    b: doc("b"),
    c: doc("c"),
    d: doc("d"),
    "fact-0": { ...card, kind: "Finding", stance: "contradicts" },
    "citation-0-0": doc("c"),
    "citation-0-1": doc("d"),
    old: {
      ...card,
      kind: "Finding",
      inactive: "Superseded",
      stance: "supports",
      parent: "retired",
    },
    retired: { ...card, kind: "Subclaim", inactive: "Superseded" },
  };
  const edges: ReplayEdge[] = [
    { from: "a", to: "b", type: "cites" },
    { from: "b", to: "c", type: "led_to" },
  ];
  const { cards } = trail(records, edges, true);
  for (const id of ["a", "b", "c", "d", "fact-0"])
    assert.equal(cards[id].edgeStance, "contradicts");
  assert.equal(cards.retired.edgeStance, undefined);
  assert.equal(cards.a.stance, undefined);
  const mixed = trail(
    {
      ...records,
      "fact-1": { ...card, kind: "Finding", stance: "supports" },
      "citation-1-0": doc("b"),
    },
    edges,
    true,
  ).cards;
  assert.equal(mixed.a.edgeStance, "Conflicting");
  assert.equal(mixed.b.edgeStance, "Conflicting");
  assert.equal(mixed.c.edgeStance, "contradicts");
  assert.equal(mixed["fact-1"].edgeStance, "supports");
});
