import test from "node:test";
import assert from "node:assert/strict";
import { mapEvents, thread, sourceLink } from "./events.js";

const history = [
  { id: "claim", type: "claim", title: "All flights stopped" },
  {
    id: "cargo",
    type: "question",
    title: "Did cargo flights depart?",
    parent: "claim",
  },
  {
    id: "lookup",
    type: "search",
    title: "Look up departures",
    parent: "cargo",
  },
  { id: "log", type: "source", title: "Flight log", parent: "lookup" },
  { id: "more", type: "lead", title: "Check the archives", parent: "log" },
  {
    id: "passenger",
    type: "question",
    title: "What about passengers?",
    parent: "claim",
  },
  { id: "extra", type: "lead", title: "Check for delays", parent: "passenger" },
];
test("collapse keeps sources and unresolved questions visible and expands only the selected branch", () => {
  const cards = mapEvents(history, new Set());
  assert.deepEqual(Object.keys(cards), ["claim", "cargo", "log", "passenger"]);
  assert.equal(cards.log.parent, "cargo");
  assert.equal(cards.cargo.summary, "Did cargo flights depart?");
  assert.equal(thread(history, "more"), "cargo");
  const expanded = mapEvents(history, new Set(["cargo"]));
  assert.equal(expanded.log.parent, "lookup");
  assert.equal(expanded.more.summary, "Check the archives");
  assert.equal(expanded.extra, undefined);
});
test("only web addresses and local saved originals can be opened", () => {
  assert.equal(sourceLink("javascript:alert(1)"), null);
  assert.equal(sourceLink("//external.example"), null);
  assert.equal(
    sourceLink("https://example.org/log"),
    "https://example.org/log",
  );
  assert.equal(sourceLink("/api/files/log", true), "/api/files/log");
  assert.equal(sourceLink("//evil.org/", true), null);
  assert.equal(sourceLink("/\\evil.org/", true), null);
});
