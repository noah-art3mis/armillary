import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { openCases } from "../adapters/workspace.js";
import { recorded } from "../fixtures/airport.js";
import { createResearch } from "../adapters/research/index.js";
import { setup, fake, input } from "./investigator-fixture.js";

test("a paused case reopens without work, then continues only on explicit resume", async (t) => {
  const started = Promise.withResolvers();
  let reads = 0,
    turns = 0;
  const options = fake(
    (messages) => {
      turns++;
      return messages.some((m) => m.role === "assistant")
        ? ["Source unavailable."]
        : [
            [
              "read",
              {
                parent: "claim",
                url: "https://example.org",
                purpose: "Check cargo",
              },
            ],
          ];
    },
    {
      read: async (_, { signal }) => {
        reads++;
        started.resolve();
        await new Promise((resolve) =>
          signal.addEventListener("abort", resolve),
        );
        signal.throwIfAborted();
      },
    },
  );
  const { app, dir } = await setup(t, options);
  const { id } = await app.create(input);
  await started.promise;
  assert.equal((await app.act(id, { action: "pause" })).status, "paused");
  await app.close();
  const viewer = openCases({ dir, ...options });
  t.after(() => viewer.close());
  assert.equal(viewer.get(id).status, "paused");
  await assert.rejects(viewer.act(id, { action: "message", text: "Find it" }));
  assert.equal(turns, 1);
  await viewer.act(id, { action: "resume" });
  const final = await viewer.idle(id);
  assert.equal(final.status, "incomplete");
  assert.equal(turns, 2);
  assert.equal(reads, 1);
  assert.ok(
    final.events.some(
      (e) => e.status === "failed" || e.status === "interrupted",
    ),
  );
});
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
test("late pause never starts another turn and an immediate pause retains the submission", async (t) => {
  let messages;
  const { app } = await setup(
    t,
    fake((ms) => {
      messages = ms;
      return ["Finished."];
    }),
  );
  const { id, revision } = await app.create(input);
  await app.act(id, { action: "pause" });
  await app.act(id, { action: "resume" });
  const done = await app.idle(id);
  assert.match(JSON.stringify(messages) || "", /cargo/);
  assert.ok(done.revision > revision);
  assert.equal((await app.act(id, { action: "pause" })).status, "incomplete");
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
  t.after(() => viewer.close());
  assert.equal(viewer.get(id).uncertain, true);
});
test("a failed terminal save ends the stream without claiming durable completion", async (t) => {
  const { DatabaseSync } = await import("node:sqlite");
  const { app, dir } = await setup(t);
  const db = new DatabaseSync(join(dir, "investigations.sqlite"));
  db.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON investigations WHEN json_extract(new.data,'$.status')!='running' BEGIN SELECT RAISE(FAIL,'PRIVATE_MARKER'); END",
  );
  db.close();
  const log = t.mock.method(console, "error", () => {});
  const { id } = await app.create({ provider: "airport" });
  const states = [];
  app.watch(id, (s) => states.push(s));
  const result = await app.idle(id);
  assert.equal(result.status, "failed");
  assert.equal(states.at(-1).failure.code, "save_failed");
  assert.deepEqual(states.at(-1).failures.at(-1), result.failure);
  assert.equal(app.busy(), false);
  assert.equal(app.get(id).status, "paused");
  assert.equal(log.mock.calls.length, 1);
  assert.match(
    log.mock.calls[0].arguments[0],
    new RegExp(result.failure.incidentId),
  );
  assert.doesNotMatch(
    JSON.stringify([states, log.mock.calls[0].arguments]),
    /PRIVATE_MARKER/,
  );
});

test("failed attempts survive resume without stale warnings or provider guesses", async (t) => {
  let n = 0;
  const { app } = await setup(t, {
    defer: true,
    providers: {
      async connect() {
        if (++n === 2) throw Error("PRIVATE_MARKER");
        return {
          get models() {
            throw Error("setup");
          },
        };
      },
    },
  });
  const { id, start } = await app.create(input);
  app.watch(id, () => {}, start);
  const failed = await app.idle(id);
  assert.equal(failed.failure.stage, "connect");
  const retry = await app.act(id, { action: "resume" });
  assert.equal(retry.failure, undefined);
  assert.equal(retry.error, undefined);
  app.watch(id, () => {}, retry.start);
  await app.idle(id);
  const saved = app.get(id);
  assert.deepEqual(
    saved.failures.map((f) => f.stage),
    ["connect", "runtime"],
  );
  assert.doesNotMatch(JSON.stringify(saved), /PRIVATE_MARKER|Check access/);
});

test("malformed Exa responses stay out of the model, log and portable archive", async (t) => {
  const { archive } = await import("../projections/archive.js");
  const log = t.mock.method(console, "error", () => {});
  let reply;
  const { app } = await setup(t, {
    ...fake((messages) => {
      if (messages.at(-1).role === "toolResult") {
        reply = messages.at(-1);
        return ["Done."];
      }
      return [
        ["search", { query: "flight", purpose: "lookup", parent: "claim" }],
      ];
    }),
    research: (o) =>
      createResearch({
        ...o,
        apiKey: "fictional",
        fetch: async () => new Response("PRIVATE_MARKER"),
      }),
  });
  const result = await app.idle((await app.create(input)).id);
  assert.equal(reply.isError, true);
  assert.doesNotMatch(
    JSON.stringify([
      reply,
      archive(result),
      log.mock.calls.map((c) => c.arguments),
    ]),
    /PRIVATE_MARKER/,
  );
  assert.equal(log.mock.calls.length, 1);
});

test("failed resume setup releases the guest admission", async (t) => {
  const { DatabaseSync } = await import("node:sqlite");
  let active = false;
  const hosted = {
    checkSession() {},
    onIdle() {},
    begin() {
      if (active) throw Error("Already active");
      active = true;
      return {
        release() {
          active = false;
        },
        research: (dir) => createResearch({ dir }),
        blocked: () => false,
        connect: async () => recorded(() => ["Done."]),
      };
    },
  };
  const { app, dir } = await setup(t, { hosted });
  const { id } = await app.create(input);
  await app.idle(id);
  const db = new DatabaseSync(join(dir, "investigations.sqlite"));
  db.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON investigations BEGIN SELECT RAISE(FAIL,'simulation'); END",
  );
  await assert.rejects(app.act(id, { action: "resume" }), /simulation/);
  db.exec("DROP TRIGGER fail");
  db.close();
  await app.act(id, { action: "resume" });
  await app.idle(id);
  assert.equal(active, false);
});
