import test from "node:test";
import assert from "node:assert/strict";
import { records } from "./session.js";
import { positions } from "./layout.js";

for (const [width, height] of [
  [1440, 860],
  [390, 630],
]) {
  test(
    "Constellation follows the long axis and keeps each search with its trigger at " +
      width,
    () => {
      const { anchors } = positions(records, "Constellation", width, height);
      const axis = width > height ? 0 : 1;
      const chain = [
        "lookup",
        "question",
        "dogs",
        "main",
        "cats",
        "article",
        "footage",
        "video",
      ];
      for (const [i, id] of chain.entries()) {
        if (i) assert.ok(anchors[id][axis] > anchors[chain[i - 1]][axis], id);
      }
      assert.notDeepEqual(anchors.city, anchors.police);
      assert.deepEqual(
        positions(records, "Constellation", width, height).anchors,
        anchors,
      );
    },
  );
}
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
      assert.ok(pt.every((v) => v > 0 && v < 100));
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
