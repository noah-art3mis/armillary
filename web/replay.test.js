import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { workspace as player } from "./workspace.svelte.ts";

test("scrubbing pauses a replay, completion restarts from the original, and exit cancels the clock", (t) => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  t.onTestFinished(() => {
    player.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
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
  player.show(source, (text) => text);
  player.onFrame = (frame) => {
    frames.push(frame);
    player.show(frame, (text) => text);
  };
  player.toggle();
  assert.equal(player.playing, true);
  assert.equal(frames.at(-1).events.length, 1);
  assert.equal(frames.at(-1).readOnly, true);
  player.seek(1);
  assert.equal(player.playing, false);
  player.setSpeed(2);
  vi.advanceTimersByTime(850);
  assert.equal(frames.at(-1).events.length, 3);
  player.toggle();
  vi.advanceTimersByTime(425);
  assert.equal(player.playing, false);
  assert.deepEqual(frames.at(-1).events, source.events);
  player.toggle();
  assert.equal(frames.at(-1).events.length, 1);
  player.end();
  assert.equal(frames.at(-1), source);
  vi.advanceTimersByTime(850);
  assert.equal(player.playback, undefined);
  assert.equal(frames.length, 5);
});

test("one workspace owns the active assessment, selection and edited budget across playback", (t) => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  t.onTestFinished(() => {
    player.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const claim = { id: "claim", type: "claim", title: "North Bay" };
  const verdict = {
    id: "v",
    type: "report",
    title: "Refuted",
    parent: "claim",
  };
  const original = {
    id: "airport",
    status: "done",
    budget: 3,
    events: [claim, verdict],
  };
  const show = (state) => player.show(state, (s) => s);
  player.onFrame = show;
  show(original);
  assert.equal(player.snapshot.verdict, verdict);
  assert.equal(player.budget, 3);
  player.selected = verdict.id;
  const updated = {
    ...original,
    events: [claim, { ...verdict, id: "revision" }],
  };
  show(updated);
  assert.equal(player.selected, "revision");
  player.budget = 4;
  player.toggle();
  assert.equal(player.selected, undefined);
  assert.equal(player.snapshot.verdict, undefined);
  player.end();
  assert.equal(player.budget, 4);
  assert.equal(player.snapshot.verdict.id, "revision");
  player.clear();
  assert.equal(player.view, undefined);
  assert.equal(player.snapshot, undefined);
  assert.equal(player.budget, undefined);
});
