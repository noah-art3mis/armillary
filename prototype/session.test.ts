import { test } from "vitest";
import assert from "node:assert/strict";
import { records, returnSteps } from "./session.ts";
import examples from "../examples/veritrace.json" with { type: "json" };

test("VeriTrace's Springfield wording remains distinguishable from the verification record", () => {
  assert.equal(
    records.debate.detail,
    examples.find((e) => e.id === "springfield")?.text,
  );
  assert.equal(records.main.parent, "debate");
  assert.ok(!records.debate.cites);
  for (const id of ["dogs", "cats"]) {
    assert.equal(records[id].parent, "main");
    assert.ok(records.debate.detail.includes(records[id].detail));
  }
  assert.equal(records.article.kind, "Fact-check");
  assert.equal(records.article.cites, "video");
});
test("the closing sequence fills every existing branch back to the main claim", () => {
  assert.deepEqual(returnSteps(), [
    ["city", "police", "video"],
    ["lookup", "footage"],
    ["question", "article"],
    ["dogs", "cats", "main"],
  ]);
});
test("search triggers and discoveries form distinct hops back to the main claim", () => {
  assert.equal(records.lookup.parent, "question");
  assert.equal(records.city.parent, "lookup");
  assert.equal(records.police.parent, "lookup");
  assert.equal(records.footage.parent, "article");
  assert.equal(records.video.parent, "footage");
  const steps = returnSteps({
    ...records,
    next: { ...records.lookup, kind: "Search", parent: "video" },
    result: { ...records.city, kind: "Evidence", parent: "next" },
  });
  assert.deepEqual(
    steps.map((step) =>
      step.filter((id) =>
        ["result", "next", "video", "footage", "article", "cats"].includes(id),
      ),
    ),
    [["result"], ["next"], ["video"], ["footage"], ["article"], ["cats"]],
  );
});
test("each example item has its own stable reference for the agent", () => {
  const codes = Object.values(records).map((item) => item.code);
  assert.ok(codes.every(Boolean));
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(records.city.code, "E1");
});
test("time and place distinguish the debate, alleged events and the actual footage", () => {
  for (const record of Object.values(records))
    assert.ok(record.date && record.place);
  assert.equal(records.debate.place, "Philadelphia, PA");
  assert.equal(records.dogs.date, "Unknown date");
  assert.equal(records.video.place, "Canton, OH");
});
