import { test } from "vitest";
import assert from "node:assert/strict";
import { partition } from "./history.ts";

test("an answer to an older question does not release the current follow-up", () => {
  const question = { type: "message", actor: "user", intent: "question" };
  const events = [
    { type: "report", id: "original" },
    { ...question, id: "first" },
    { ...question, id: "second" },
    { type: "note", id: "late", parent: "first", actor: "investigator" },
    { type: "report", id: "chat", parent: "second" },
  ];
  assert.equal(partition(events).verdict.id, "original");
});
