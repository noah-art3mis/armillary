import test from "node:test";
import assert from "node:assert/strict";
import { trail } from "./trail.js";
test("trace a finding through a reference chain without showing repeated quotes or workflow events", () => {
  const doc = (name) => ({
    url: "https://example.org/" + name,
    kind: "Evidence",
    summary: name,
  });
  const all = {
    claim: {},
    step: { kind: "Action" },
    search: { kind: "Search" },
    a: doc("a"),
    b: doc("b"),
    c: doc("c"),
    d: doc("unused"),
    "fact-0": { kind: "Finding", stance: "supports" },
    "citation-0-0": doc("c"),
    "citation-0-1": doc("c"),
  };
  const edges = [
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
import { presentation } from "./layout.js";
import { graphData } from "./archive.js";
test("opaque story identifiers yield to the article slug or publisher", () => {
  const events = [
    { type: "claim", text: "Airport" },
    ...[
      "https://news.example.org/airport-still-open/6f61386c-ff7b-11ea-b555-4d71a9254f4b_story.html",
      "https://news.example.org/6f61386c-ff7b-11ea-b555-4d71a9254f4b_story.html",
    ].map((text) => ({ type: "web", text, search: false })),
  ].map((e) => ({ ...e, at: "2026-01-01T00:00:00Z" }));
  const { records } = presentation(graphData(events), events);
  assert.match(records["web-0"].summary, /airport still open/i);
  assert.equal(records["web-1"].summary, "news.example.org");
});
