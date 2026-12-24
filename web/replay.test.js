import test from "node:test";
import assert from "node:assert/strict";
import { createReplay } from "./replay.js";

test("scrubbing pauses a replay, completion restarts from the original, and exit cancels the clock", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const source = {
    status: "done",
    events: [
      { type: "claim" },
      { type: "source" },
      { type: "lead", actor: "reader" },
      { type: "report" },
    ],
  };
  const frames = [];
  let speed = 1;
  const player = createReplay({
    speed: () => speed,
    show: (frame) => frames.push(frame),
    changed() {},
  });
  player.toggle(source);
  assert.equal(player.phase, "playing");
  assert.equal(frames.at(-1).events.length, 1);
  assert.equal(frames.at(-1).readOnly, true);
  player.seek(1);
  assert.equal(player.phase, "paused");
  speed = 2;
  player.reschedule();
  t.mock.timers.tick(850);
  assert.equal(frames.at(-1).events.length, 3);
  player.toggle(frames.at(-1));
  t.mock.timers.tick(425);
  assert.equal(player.phase, "finished");
  assert.deepEqual(frames.at(-1).events, source.events);
  player.toggle(frames.at(-1));
  assert.equal(frames.at(-1).events.length, 1);
  assert.equal(player.exit(), source);
  t.mock.timers.tick(850);
  assert.equal(player.phase, "idle");
  assert.equal(frames.length, 4);
});
