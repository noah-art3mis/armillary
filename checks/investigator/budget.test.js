import { test } from "vitest";
import assert from "node:assert/strict";
import { openCases } from "../../adapters/workspace.ts";
import { createResearch } from "../../adapters/research/index.ts";
import { recorded } from "../../fixtures/airport.js";
import { fake, input, setup } from "./fixtures.js";

test("a budget pause lets the user raise the threshold and retry the investigation", async (t) => {
  let turns = 0,
    searches = 0;
  const { app } = await setup(
    t,
    fake(
      () => {
        turns++;
        return turns === 1
          ? [
              [
                "search",
                { query: "records", parent: "claim", purpose: "Find records" },
              ],
            ]
          : ["No evidence."];
      },
      {
        search: async () => {
          searches++;
          return { results: [], cost: 0.007 };
        },
      },
    ),
  );
  const { id } = await app.create({ ...input, budget: 0.001 });
  assert.equal((await app.idle(id)).status, "paused");
  assert.equal(turns, 1);
  assert.equal(searches, 0);
  await app.act(id, { action: "resume", budget: 1 });
  assert.equal((await app.idle(id)).status, "incomplete");
  assert.equal(turns, 2);
});

test("a turn without an OpenRouter receipt or cost marks spending uncertain", async (t) => {
  const { app } = await setup(
    t,
    fake(() => ["Finished."]),
  );
  const { id } = await app.create(input);
  assert.equal((await app.idle(id)).uncertain, true);
});

test("correcting a pending direct read prevents new paid fallback work", async (t) => {
  const started = Promise.withResolvers(),
    release = Promise.withResolvers();
  let calls = 0;
  const options = fake((ms) =>
    ms.some((m) => m.role === "assistant")
      ? ["Done."]
      : [
          [
            "read",
            {
              parent: "claim",
              url: "https://example.org/notice",
              purpose: "Check the date",
            },
          ],
        ],
  );
  options.research = (config) =>
    createResearch({
      ...config,
      apiKey: "fictional",
      download: async () => {
        started.resolve();
        await release.promise;
        throw Error("HTTP 404");
      },
      fetch: async () => {
        calls++;
        throw Error("Unexpected fallback");
      },
    });
  const { app } = await setup(t, options);
  const { id } = await app.create(input);
  await started.promise;
  await app.act(id, { action: "message", text: "13 May" });
  release.resolve();
  await app.idle(id);
  assert.equal(calls, 0);
});

test("parallel direct reads cannot reserve the same fallback budget", async (t) => {
  let calls = 0;
  const options = fake((ms) =>
    ms.some((m) => m.role === "assistant")
      ? ["Done."]
      : ["a", "b"].map((p) => [
          "read",
          { parent: "claim", url: "https://example.org/" + p, purpose: p },
        ]),
  );
  options.research = (config) =>
    createResearch({
      ...config,
      apiKey: "fictional",
      download: async () => {
        throw Error("HTTP 404");
      },
      fetch: async (_, init) => {
        calls++;
        return Response.json({
          results: [{ url: JSON.parse(init.body).urls[0], text: "Flight log" }],
        });
      },
    });
  const { app } = await setup(t, options);
  const { id } = await app.create({ ...input, budget: 0.001 });
  const result = await app.idle(id);
  assert.equal(calls, 1);
  assert.equal(result.cost, 0.001);
  assert.equal(result.status, "paused");
});

test("pausing an active model request preserves the unknown charge on reopen", async (t) => {
  const started = Promise.withResolvers();
  const connection = recorded(() => []);
  connection.models.streamSimple = (_, __, { signal }) => ({
    async *[Symbol.asyncIterator]() {
      started.resolve();
      await new Promise((resolve) => signal.addEventListener("abort", resolve));
    },
    result: () => ({ stopReason: "aborted" }),
  });
  const { app, dir } = await setup(t, {
    providers: { connect: async () => connection },
  });
  const { id } = await app.create(input);
  await started.promise;
  await app.act(id, { action: "pause" });
  await app.close();
  const viewer = openCases({ dir });
  t.onTestFinished(() => viewer.close());
  assert.equal(viewer.get(id).uncertain, true);
});
