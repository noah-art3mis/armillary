import type { InvestigationEvent } from "./events.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { partition } from "./history.ts";

test("an answer to an older question does not release the current follow-up", () => {
  const question = {
    type: "message",
    actor: "user",
    intent: "question",
    parent: "claim",
    title: "Follow-up",
    at: "2026-01-01",
  } as const;
  const events: InvestigationEvent[] = [
    {
      type: "report",
      id: "original",
      title: "Report",
      parent: "claim",
      at: question.at,
      links: [],
      classification: "Supported",
    },
    { ...question, id: "first" },
    { ...question, id: "second" },
    {
      type: "note",
      id: "late",
      parent: "first",
      actor: "investigator",
      at: question.at,
      title: "Answer",
    },
    {
      type: "report",
      id: "chat",
      parent: "second",
      at: question.at,
      title: "Follow-up report",
      links: [],
      classification: "Supported",
    },
  ];
  assert.equal(partition(events).verdict?.id, "original");
});
