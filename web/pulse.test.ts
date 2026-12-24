import { test } from "vitest";
import assert from "node:assert/strict";
import { pulseOffset } from "./pulse.ts";

test("two evenly spaced pulses travel from evidence through the claim to the verdict", () => {
  // Four evidence edges plus the final edge from claim to verdict.
  const at = (step: number, depth: number) => pulseOffset(step * 920, 4, depth);
  for (const depth of [4, 3, 2, 1, 0]) {
    const midpoint = 4 - depth + 0.5;
    assert.equal(Math.abs(at(midpoint, depth)), 0);
    assert.equal(Math.abs(at(midpoint + 2.5, depth)), 0);
    assert.equal(at(midpoint - 0.25, depth), depth ? -0.25 : 0.25);
    assert.equal(at(midpoint + 0.25, depth), depth ? 0.25 : -0.25);
  }
});
