import test from "node:test";
import assert from "node:assert/strict";
import { excerpt } from "./excerpt.js";
import { costRows } from "./costs.js";
test("quotes retain both ends, preserve Unicode and borrow unused space from the other side", () => {
  const quote = "Cargo left";
  for (const [before, after] of [
    ["", "a".repeat(700)],
    ["✈".repeat(700), ""],
    ["🛫".repeat(700), "b".repeat(700)],
  ]) {
    const result = excerpt(before + quote + after, quote);
    assert.equal([...(result.before + quote + result.after)].length, 480);
    assert.equal(result.before.startsWith("…"), !!before);
    assert.equal(result.after.endsWith("…"), !!after);
    assert.ok((result.before + result.after).isWellFormed());
    if (before && after)
      assert.ok(Math.abs([...result.before].length - result.after.length) <= 1);
  }
  assert.deepEqual(excerpt("ABC", "B"), { before: "A", after: "C" });
  assert.equal(excerpt("ABC", "D"), null);
  const long = "x".repeat(550);
  assert.deepEqual(excerpt("before" + long + "after", long), {
    before: "",
    after: "",
  });
});
test("cost rows count search and reading charges once and retain other expenses", () => {
  const events = [
    { type: "search", cost: 0.007 },
    { type: "search", cost: 0.007 },
    { type: "note", actor: "reader", cost: 0 },
    { type: "source", cost: 0.004 },
    { type: "source", mime: "image/jpeg", cost: 0.01 },
    { type: "gap", cost: 0.001 },
  ];
  const data = { cost: 0.049, modelCost: 0.02, events };
  assert.deepEqual(costRows(data), [
    ["Model", 0.02],
    ["Searches (2)", 0.014],
    ["Source reads", 0.004],
    ["Images", 0.01],
    ["Other", 0.001],
  ]);
  assert.equal(
    costRows({ ...data, modelCost: undefined })[0][1].toFixed(4),
    "0.0200",
  );
});
