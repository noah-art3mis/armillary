import type { Message } from "@earendil-works/pi-ai";
import type { PiConnection } from "../adapters/pi/investigator.ts";
import { billedAnswer } from "./fixtures/model.ts";
import { present } from "./fixtures/present.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { setup } from "./investigator/fixtures.ts";
import { recorded, type RecordedTurns } from "../fixtures/airport.ts";
import { reviewer } from "../adapters/openrouter/review.ts";

test("the Pi report hook checks a real tool submission before acceptance and charges only the enabled case", async (t) => {
  const draft = {
    parent: "claim",
    title: "No records",
    detail: "Archive unavailable.",
    links: ["e1"],
    classification: "Not Enough Evidence",
    type: "report",
  };
  const gap = {
    type: "gap",
    parent: "claim",
    title: "Flight log unavailable",
    detail: "Could not access the log.",
  };
  const replies = [
    { objections: [{ reason: "Archive search was never attempted." }] },
    { decisions: [{ confirmed: true, reason: "No retrieval recorded." }] },
  ];
  const calls: Message[][] = [];
  let enabled = false;
  const providers = {
    async connect() {
      let turn = 0;
      const turns: ReturnType<RecordedTurns>[] = [
        [["record", gap]],
        [["record", draft]],
        ["Finished."],
      ];
      const connection: PiConnection = recorded(() => turns[turn++]);
      if (enabled) {
        const { models, model } = connection;
        models.completeSimple = async (chosen, context) => {
          calls.push(context.messages);
          return billedAnswer(chosen, replies.shift(), 0.1, 15);
        };
        connection.review = reviewer(
          models,
          present(models.getModel(model.provider, model.modelId)),
        );
      }
      return connection;
    },
  };
  const { app } = await setup(t, { providers });
  const run = async () =>
    app.idle(
      (
        await app.create({
          provider: "openrouter",
          text: "Did the airport close?",
        })
      ).id,
    );
  const baseline = await run();
  assert.equal(baseline.status, "done");
  assert.equal(baseline.cost, 0);
  assert.equal(calls.length, 0);
  enabled = true;
  const candidate = await run();
  assert.equal(candidate.status, "incomplete");
  assert.equal(candidate.tokens, 30);
  assert.equal(candidate.cost, 0.2);
  assert.equal(calls.length, 2);
  assert.ok(app.get(candidate.id).events.find((e) => e.review?.blocked));
});
