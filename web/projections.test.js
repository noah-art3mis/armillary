import { test } from "vitest";
import assert from "node:assert/strict";
import { evidenceCards } from "./projections.js";
import { projectGraph } from "../projections/graph.ts";

test("evidence tracks active premises in reverse order, even before a verdict and in passage archives", () => {
  const events = [
    { id: "claim", type: "claim" },
    { id: "q", type: "question", parent: "claim" },
    { id: "s", type: "source", parent: "q" },
    { id: "p", type: "passage", parent: "s" },
    {
      id: "f",
      type: "finding",
      links: ["p"],
      relation: "supports",
      parent: "q",
    },
  ];
  const current = evidenceCards(events);
  assert.deepEqual(Object.keys(current), ["claim", "f", "p", "s"]);
  assert.equal(current.p.parent, "f");
  assert.equal(current.p.code, "04");
  assert.equal(current.s.parent, "p");
  assert.equal(current.s.edgeStance, "supports");
  events.push(
    {
      id: "other",
      type: "finding",
      links: ["p"],
      relation: "contradicts",
      parent: "q",
    },
    { id: "gap", type: "gap", parent: "q", links: ["p"] },
    {
      id: "v",
      type: "report",
      parent: "claim",
      title: "Partial",
      links: ["f", "other"],
    },
  );
  const one = evidenceCards([
    ...events.slice(0, -1),
    { ...events.at(-1), links: ["other"] },
  ]);
  assert.equal(one.p.parent, "other");
  assert.equal(one.f.detached, true);
  const final = evidenceCards(events);
  assert.equal(final.f.parent, "v");
  assert.equal(final.gap.detached, true);
  assert.equal(final.s.edgeStance, "Conflicting");
  assert.equal(final.f.edgeStance, "supports");
  assert.equal(final.other.edgeStance, "contradicts");
  assert.equal(Object.keys(final).length, 6);
});

test("an inactive assertion stays in the investigation without hiding its active observation", () => {
  const events = [
    { id: "claim", type: "claim" },
    { id: "source", type: "source", parent: "claim" },
    { id: "passage", type: "observation", parent: "source" },
    { id: "old", type: "source", parent: "claim", status: "stopped" },
    {
      id: "assertion",
      type: "assertion",
      parent: "old",
      links: ["passage"],
    },
  ];
  const { records } = projectGraph(events, new Set());
  assert.ok(records.assertion);
  assert.ok(records.passage);
  assert.deepEqual(Object.keys(evidenceCards(events)), [
    "claim",
    "passage",
    "source",
  ]);
});
