import test from "node:test";
import assert from "node:assert/strict";
import { records } from "./session.js";
import { arrange } from "./layout.js";
function positions(graph, view, width, height) {
  const { nodes } = arrange(
    graph,
    view,
    Object.keys(graph).map((id) => ({ id, width: 100, height: 80 })),
    width,
    height,
  );
  const center = nodes.find((n) => n.id === "main");
  return {
    anchors: Object.fromEntries(
      nodes.map((n) => [n.id, [n.x - center.x, n.y - center.y]]),
    ),
  };
}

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
    assert.ok(
      anchors[id].every((v, i) => Math.abs(v - xy[i]) < 1e-8),
      "a new hop must not move " + id,
    );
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
  const { anchors } = positions(trail, "Pyramid", 1400, 600);
  assert.ok(anchors.police[0] - anchors.city[0] > 100);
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

test("a full investigation keeps every measured label and route in bounds", () => {
  const graph = { claim: {} };
  for (let i = 1; i <= 46; i++)
    graph[i] = { parent: i <= 16 ? "claim" : String(i - 16) };
  const sizes = Object.keys(graph).map((id, i) => ({
    id,
    width: 90 + i,
    height: 80,
  }));
  for (const view of ["Pyramid", "Radial", "Constellation"]) {
    const { nodes, scale } = arrange(graph, view, sizes, 390, 610);
    assert.equal(nodes.length, 47);
    for (const a of nodes) {
      assert.ok(a.x >= a.width / 2 && a.y >= a.height / 2);
      assert.ok(
        (a.x + a.width / 2) * scale <= 390 &&
          (a.y + a.height / 2) * scale <= 610,
      );
      for (const b of nodes)
        if (a !== b)
          assert.ok(
            Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
              Math.abs(a.y - b.y) >= (a.height + b.height) / 2,
          );
    }
  }
});
test("a single pivot with a wide fork keeps every spoke clear of its source", () => {
  const graph = { source: {}, pivot: { parent: "source" } };
  for (let i = 0; i < 12; i++) graph["leaf" + i] = { parent: "pivot" };
  for (const view of ["Radial", "Constellation"]) {
    const {
      nodes: [source, pivot, ...leaves],
    } = arrange(
      graph,
      view,
      Object.keys(graph).map((id) => ({ id, width: 130, height: 80 })),
      1000,
      700,
    );
    for (const leaf of leaves) {
      const t = (source.y - pivot.y) / (leaf.y - pivot.y);
      if (t > 0 && t < 1)
        assert.ok(
          Math.abs(pivot.x + t * (leaf.x - pivot.x) - source.x) > 65,
          view,
        );
    }
  }
});
test("Pyramid keeps a returned thread in its own column across a switch", () => {
  const records = {
    claim: {},
    a: { parent: "claim", thread: "alpha" },
    b: { parent: "claim", thread: "beta" },
    a1: { parent: "a", thread: "alpha" },
    b1: { parent: "b", thread: "beta" },
    a2: { parent: "a", thread: "alpha" },
  };
  const sizes = Object.keys(records).map((id) => ({
    id,
    width: 140,
    height: 90,
  }));
  const {
    nodes: [root, a, b, a1, b1, a2],
  } = arrange(records, "Pyramid", sizes, 1200, 800);
  assert.equal(a.x, a1.x);
  assert.equal(a.x, a2.x);
  assert.notEqual(a.x, b.x);
  assert.ok(root.y < a.y && a.y < a1.y && a1.y < a2.y && b.y < b1.y);
});
