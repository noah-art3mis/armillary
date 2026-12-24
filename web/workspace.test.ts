import { sample } from "./test-data.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { destination } from "./navigation.ts";
import { caseActions, Playback } from "./workspace.ts";

test("an incomplete live investigation can continue by message or resume", () => {
  const live = { status: "incomplete" as const, provider: "durable" };
  assert.deepEqual(caseActions(live), {
    run: "Resume",
    budget: true,
    compose: true,
    replay: true,
  });
  assert.equal(caseActions({ ...live, provider: "airport" }).budget, false);
  assert.equal(caseActions({ ...live, status: "paused" }).compose, false);
  assert.equal(caseActions({ ...live, status: "running" }).run, "Pause");
  assert.equal(caseActions({ ...live, status: "running" }).replay, false);
});
test("archives can replay but neither archives nor replay frames can modify a case", () => {
  const readOnly = {
    provider: "airport",
    readOnly: true,
    status: "failed" as const,
  };
  assert.deepEqual(caseActions(readOnly), {
    run: null,
    budget: false,
    compose: false,
    replay: true,
  });
  assert.equal(caseActions({ ...readOnly, status: "replaying" }).replay, false);
});

test("replay groups administrative events and preserves the full case when scrubbing", () => {
  const original = {
    id: "airport",
    title: "Airport",
    cost: 0,
    provider: "airport",
    status: "done" as const,
    events: [
      { ...sample.claim, id: "claim" },
      {
        ...sample.note,

        actor: "investigator",
        title: "Investigator",
        detail: "Let me record the findings.",
      },
      { ...sample.question, id: "e2" },
    ],
  };
  const playback = new Playback(original);
  assert.equal(playback.length, 2);
  assert.deepEqual(playback.frame(1), {
    ...original,
    status: "replaying",
    readOnly: true,
  });
  assert.deepEqual(playback.frame(0).events, original.events.slice(0, 2));
  assert.equal(playback.original.events.length, 3);
});

test("navigation protects local-only and imported views when their context is unavailable", () => {
  assert.equal(destination("#tokens", true, false), "home");
  assert.equal(destination("#tokens", false, false), "tokens");
  assert.equal(destination("#archive", false, false), "home");
  assert.equal(destination("#archive", true, true), "archive");
  assert.equal(destination("#case=airport", true, false), "case");
  assert.equal(destination("#methodology", false, false), "methodology");
});
