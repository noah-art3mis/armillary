import { caseState, fixtureSession } from "../checks/fixtures/cases.ts";
import type { Investigation } from "../domain/events.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { investigator } from "./investigator.ts";

test("model dispatch checkpoints before a retry and the answer settles against the current question", () => {
  const state = caseState();
  const saved: Investigation[] = [];
  const port = investigator(
    fixtureSession(state, {
      metered: true,
      save: () => saved.push(structuredClone(state)),
      canSpend: () => true,
    }),
  );
  assert.equal(port.request()?.allowTools, true);
  assert.equal(saved[0].modelPending, true);
  state.events.push({
    id: "question",
    type: "message",
    actor: "user",
    intent: "question",
    title: "Is the airport open?",
    parent: "claim",
    at: "2026-01-01",
  });
  assert.equal(port.request()?.allowTools, false);
  assert.equal(saved[1].uncertain, true);
  port.received({
    text: "Airport open",
    cost: 0.12,
    tokens: 15,
    complete: true,
    aborted: false,
    receipted: true,
  });
  assert.equal(saved[2].modelPending, undefined);
  assert.equal(saved[2].events.at(-1)?.parent, "question");
  assert.equal(saved[2].modelCost, 0.12);
  assert.equal(saved[2].tokens, 15);
});
