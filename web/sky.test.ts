import { test } from "vitest";
import assert from "node:assert/strict";
import { perspective, project } from "./sky.ts";

test("travelling through the sky moves near stars farther than distant ones", () => {
  const near = perspective(0.2, 1);
  const far = perspective(0.04, 1);
  assert.equal(perspective(0.2, 0), 1);
  assert.ok(near > far && far > 1);
  assert.ok(perspective(0.2, 0.5) < near);
});

test("stars turn in staggered groups and return to their starting positions", () => {
  const star = {
    x: 0,
    y: 0,
    size: 1,
    phase: 0,
    left: 800,
    top: 291,
    radius: 1,
    inverseDepth: 0.1,
  };
  const early = { ...star, stagger: 0 };
  const late = { ...star, stagger: 1 };
  const field = [early, late];
  const at = (progress: number) => project(field, 1000, 600, progress);
  at(0);
  const { x, y } = late;
  assert.equal(x, star.left);
  assert.equal(y, star.top);
  at(0.1);
  assert.equal(late.x, x);
  assert.equal(late.y, y);
  assert.ok(early.y > y);
  at(1);
  assert.equal(early.x, late.x);
  assert.equal(early.y, late.y);
  at(0);
  assert.equal(early.x, x);
  assert.equal(early.y, y);
});
