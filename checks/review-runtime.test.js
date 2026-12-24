import { test } from "vitest";
import assert from "node:assert/strict";
import { setup } from "./investigator/fixtures.js";
import { recorded } from "../fixtures/airport.js";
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
  const calls = [];
  let enabled = false;
  const providers = {
    async connect() {
      let turn = 0;
      const connection = recorded(
        () => [[["record", gap]], [["record", draft]], ["Finished."]][turn++],
      );
      if (enabled)
        connection.review = reviewer(
          {
            async completeSimple(model, context) {
              calls.push(context.messages);
              return {
                usage: {
                  cost: { total: 0.1, totalFromProvider: true },
                  totalTokens: 15,
                },
                stopReason: "stop",
                content: [
                  { type: "text", text: JSON.stringify(replies.shift()) },
                ],
              };
            },
          },
          connection.model,
        );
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
