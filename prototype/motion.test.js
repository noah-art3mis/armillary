import { test } from "vitest";
import assert from "node:assert/strict";
import { layoutEase } from "./motion.js";
test("layout easing settles smoothly at both ends and moves forward without overshoot", () => {
  assert.equal(layoutEase(0), 0);
  assert.equal(layoutEase(1), 1);
  assert.equal(layoutEase(0.5), 0.5);
  assert.ok(layoutEase(0.1) < 0.02 && layoutEase(0.9) > 0.98);
  let previous = 0;
  for (let i = 1; i <= 100; i++) {
    const v = layoutEase(i / 100);
    assert.ok(v >= previous && v <= 1);
    previous = v;
  }
});
