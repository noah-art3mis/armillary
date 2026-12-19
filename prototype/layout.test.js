import test from "node:test";
import assert from "node:assert/strict";
import { records } from "./session.js";
import { positions } from "./layout.js";

test("each Constellation arm winds outward from the claim in discovery order", () => {
  const graph = { ...records };
  let parent = "video";
  const tail = [];
  for (let i = 0; i < 10; i++) {
    const id = "follow" + i;
    graph[id] = { parent, kind: i % 2 ? "Evidence" : "Search" };
    tail.push(id);
    parent = id;
  }
  const { anchors } = positions(graph, "Constellation", 1440, 860);
  const original = positions(records, "Constellation", 1440, 860).anchors;
  for (const [id, xy] of Object.entries(original))
    assert.deepEqual(anchors[id], xy, "a new hop must not move " + id);
  const [cx, cy] = anchors.main;
  for (const chain of [
    ["dogs", "question", "lookup", "police"],
    ["cats", "article", "footage", "video", ...tail],
  ]) {
    let previous,
      radius = 0,
      turn = 0;
    for (const id of chain) {
      const x = anchors[id][0] - cx,
        y = anchors[id][1] - cy;
      assert.ok(Math.hypot(x, y) > radius, id + " must be farther out");
      if (previous) {
        const [px, py] = previous;
        const angle = Math.atan2(px * y - py * x, px * x + py * y);
        assert.ok(angle > 0, id + " must turn in the same direction");
        turn += angle;
      }
      previous = [x, y];
      radius = Math.hypot(x, y);
    }
    if (chain.includes("video")) assert.ok(turn > 2 * Math.PI);
  }
  assert.notDeepEqual(anchors.city, anchors.police);
});
test("Pyramid card widths stay inside their leaf lanes", () => {
  const trail = {
    ...records,
    third: { parent: "main" },
    other: { parent: "third" },
  };
  const { anchors, cardWidth = 117 } = positions(trail, "Pyramid", 390, 630);
  const left = anchors.city[0] * 3.9,
    right = anchors.police[0] * 3.9;
  assert.ok(left > cardWidth / 2 && right - left > cardWidth);
});
test("All layouts accept longer discovery trails without fixture coordinates", () => {
  const trail = { ...records };
  let parent = "video";
  for (const id of [
    "search1",
    "passage1",
    "search2",
    "passage2",
    "search3",
    "passage3",
  ]) {
    trail[id] = {
      kind: id.startsWith("search") ? "Search" : "Evidence",
      parent,
    };
    parent = id;
  }
  for (const view of ["Constellation", "Radial", "Pyramid"]) {
    const { anchors } = positions(trail, view, 390, 630);
    assert.deepEqual(Object.keys(anchors).sort(), Object.keys(trail).sort());
    assert.equal(
      new Set(Object.values(anchors).map(String)).size,
      Object.keys(trail).length,
    );
    for (const pt of Object.values(anchors))
      assert.ok(pt.every(Number.isFinite));
  }
});
test("siblings and a third lead have separate positions even when the middle branch forks", () => {
  for (const graph of [
    records,
    { ...records, third: { parent: "main" }, other: { parent: "third" } },
  ]) {
    for (const view of ["Constellation", "Radial", "Pyramid"]) {
      const { anchors } = positions(graph, view, 390, 630);
      assert.equal(
        new Set(Object.values(anchors).map(String)).size,
        Object.keys(graph).length,
        view,
      );
    }
  }
});
