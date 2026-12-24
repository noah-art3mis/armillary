import { arrange } from "../prototype/layout/index.ts";
import type { InvestigationEvent as Event } from "../domain/events.ts";
import { sample } from "./test-data.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { evidenceCards } from "./projections.ts";
import { projectGraph } from "../projections/graph.ts";

test("evidence tracks active premises in reverse order, even before a verdict and in passage archives", () => {
  const events: Event[] = [
    { ...sample.claim, id: "claim" },
    { ...sample.question, id: "q", parent: "claim" },
    { ...sample.source, id: "s", parent: "q" },
    { ...sample.passage, id: "p", parent: "s" },
    {
      ...sample.finding,
      id: "f",

      links: ["p"],
      relation: "supports" as const,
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
      ...sample.finding,
      id: "other",

      links: ["p"],
      relation: "contradicts" as const,
      parent: "q",
    },
    { ...sample.gap, id: "gap", parent: "q", links: ["p"] },
    {
      ...sample.report,
      id: "v",

      parent: "claim",
      title: "Partial",
      links: ["f", "other"],
    },
  );
  const verdict = events.at(-1);
  assert.ok(verdict?.type === "report");
  const one = evidenceCards([
    ...events.slice(0, -1),
    { ...verdict, links: ["other"] },
  ]);
  assert.equal(one.p.parent, "other");
  assert.deepEqual(one.p.otherParents, ["f", "gap"]);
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
  const events: Event[] = [
    { ...sample.claim, id: "claim" },
    { ...sample.source, id: "source", parent: "claim" },
    { ...sample.observation, id: "passage", parent: "source" },
    { ...sample.source, id: "old", parent: "claim", status: "stopped" },
    {
      ...sample.assertion,
      id: "assertion",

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

test("each observation connects to the same single source card", () => {
  const cards = evidenceCards([
    sample.claim,
    sample.source,
    { ...sample.observation, parent: "source" },
    { ...sample.observation, id: "second", parent: "source" },
  ]);
  assert.equal(cards.source.parent, "observation");
  assert.deepEqual(cards.source.otherParents, ["second"]);
});

test("Evidence Constellation centers the verdict and keeps shared premises on distinct rings", () => {
  const cards = evidenceCards([
    { ...sample.claim, id: "claim" },
    { ...sample.source, id: "s", parent: "claim" },
    { ...sample.passage, id: "p", parent: "s" },
    {
      ...sample.finding,
      id: "f",
      links: ["p"],
      parent: "claim",
      relation: "supports",
    },
    {
      ...sample.finding,
      id: "g",
      links: ["p"],
      parent: "claim",
      relation: "supports",
    },
    { ...sample.report, id: "r", links: ["f", "g"], parent: "claim" },
  ]);
  const sizes = Object.keys(cards).map((id) => ({ id, width: 80, height: 90 }));
  const { nodes, scale } = arrange(cards, "Constellation", sizes, 800, 600);
  const [root, f, g, p, s] = nodes;
  const radius = (n: typeof root) => Math.hypot(n.x - root.x, n.y - root.y);
  assert.equal(root.id, "r");
  assert.ok(
    Math.abs(root.x * scale - 400) < 1e-6 &&
      Math.abs(root.y * scale - 300) < 1e-6,
  );
  assert.ok(Math.abs(radius(f) - radius(g)) < 1e-6);
  assert.ok(radius(s) > radius(p) && radius(p) > radius(g));
});
