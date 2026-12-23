import test from "node:test";
import assert from "node:assert/strict";
import { perspective } from "./sky.js";

test("travelling through the sky moves near stars farther than distant ones", () => {
  const near = perspective(0.2, 1);
  const far = perspective(0.04, 1);
  assert.equal(perspective(0.2, 0), 1);
  assert.ok(near > far && far > 1);
  assert.ok(perspective(0.2, 0.5) < near);
});
