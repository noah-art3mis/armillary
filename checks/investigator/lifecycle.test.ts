import type { Message, Models } from "@earendil-works/pi-ai";
import type { Snapshot } from "../../projections/snapshot.ts";
import { present } from "../fixtures/present.ts";
import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { join } from "node:path";
import { openCases } from "../../adapters/workspace.ts";
import { createResearch } from "../../adapters/research/index.ts";
import { recorded, type RecordedTurns } from "../../fixtures/airport.ts";
import { fake, input, setup } from "./fixtures.ts";

test("stop and correct before a late return, and keep a changed conclusion open", async (t) => {
  const started = Promise.withResolvers<void>(),
    release = Promise.withResolvers<void>();
  const seen: Message[][] = [];
  const { app } = await setup(
    t,
    fake(
      (messages) => {
        seen.push(messages);
        const calls: ReturnType<RecordedTurns> = [
          [
            "record",
            {
              type: "question",
              title: "Cargo?",
              parent: "claim",
              detail: "Check the log.",
            },
          ],
          [
            "read",
            {
              url: "https://example.org",
              purpose: "Look for cargo",
              parent: "e1",
            },
          ],
          [
            "search",
            { query: "cargo", parent: "e1", purpose: "Find alternatives" },
          ],
        ];
        calls.splice(2, 0, [
          "classify",
          { message: "e3", intent: "correction" },
        ]);
        return [calls[seen.length - 1] ?? "Unresolved"];
      },
      {
        read: async () => {
          started.resolve();
          await release.promise;
          return {
            title: "Log",
            text: "Old log",
            origin: "direct",
            cost: 0,
            at: "2026-01-01T00:00:00.000Z",
          };
        },
        search: async () => assert.fail("stopped search"),
      },
    ),
  );
  const { id } = await app.create(input);
  await started.promise;
  await app.act(id, { action: "message", target: "claim", text: "13 May" });
  await app.act(id, { action: "stop", target: "e1" });
  release.resolve();
  const result = await app.idle(id);
  assert.equal(result.events.find((e) => e.title === "Log")?.status, "stopped");
  assert.equal(result.events.find((e) => e.id === "e1")?.status, "stopped");
  assert.match(JSON.stringify(seen[2]), /13 May/);
  assert.ok(!result.events.some((e) => e.type === "search"));
});

test("a paused case reopens without work, then continues only on explicit resume", async (t) => {
  const started = Promise.withResolvers<void>();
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
      read: async (_, { signal: requestSignal }) => {
        const signal = present(requestSignal);
        reads++;
        started.resolve();
        await new Promise<void>((resolve) =>
          signal.addEventListener("abort", () => resolve()),
        );
        signal.throwIfAborted();
        return assert.fail("Read did not abort");
      },
    },
  );
  const { app, dir } = await setup(t, options);
  const { id } = await app.create(input);
  await started.promise;
  assert.equal((await app.act(id, { action: "pause" })).status, "paused");
  await app.close();
  const viewer = openCases({ dir, ...options });
  t.onTestFinished(() => viewer.close());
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

test("pursuing a saved lead after completion preserves the earlier history and target", async (t) => {
  let prompt = "";
  const { app } = await setup(
    t,
    fake((messages) => {
      prompt = JSON.stringify(messages);
      return messages.some((m) => m.role === "assistant")
        ? ["Saved."]
        : [
            [
              "record",
              {
                type: "lead",
                parent: "claim",
                title: "Check the log",
                detail: "Inspect it.",
              },
            ],
          ];
    }),
  );
  const { id } = await app.create(input);
  await app.idle(id);
  await app.act(id, { action: "pursue", target: "e1" });
  const result = await app.idle(id);
  assert.equal(result.events[1].status, "pursued");
  assert.match(prompt, /pursue/i);
  assert.equal(
    result.events.find((e) => e.type === "instruction")?.parent,
    "e1",
  );
});

test("late pause never starts another turn and an immediate pause retains the submission", async (t) => {
  let messages: Message[] | undefined;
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
  assert.ok(present(done.revision) > present(revision));
  assert.equal((await app.act(id, { action: "pause" })).status, "incomplete");
});

test("a failed terminal save ends the stream without claiming durable completion", async (t) => {
  const { DatabaseSync } = await import("node:sqlite");
  const { app, dir } = await setup(t);
  const db = new DatabaseSync(join(dir, "investigations.sqlite"));
  db.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON investigations WHEN json_extract(new.data,'$.status')!='running' BEGIN SELECT RAISE(FAIL,'PRIVATE_MARKER'); END",
  );
  db.close();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { id } = await app.create({ provider: "airport" });
  const states: Snapshot[] = [];
  app.watch(id, (s) => states.push(s));
  const result = await app.idle(id);
  assert.equal(result.status, "failed");
  assert.equal(states.at(-1)?.failure?.code, "save_failed");
  assert.deepEqual(states.at(-1)?.failures?.at(-1), result.failure);
  assert.equal(app.busy(), false);
  assert.equal(app.get(id).status, "paused");
  assert.equal(log.mock.calls.length, 1);
  assert.match(
    log.mock.calls[0][0],
    new RegExp(present(result.failure).incidentId),
  );
  assert.doesNotMatch(
    JSON.stringify([states, log.mock.calls[0]]),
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
          model: { provider: "fixture", modelId: "airport" },
          get models(): Models {
            throw Error("setup");
          },
        };
      },
    },
  });
  const { id, start } = await app.create(input);
  app.watch(id, () => {}, start);
  const failed = await app.idle(id);
  assert.equal(failed.failure?.stage, "connect");
  const retry = await app.act(id, { action: "resume" });
  assert.equal(retry.failure, undefined);
  assert.equal(retry.error, undefined);
  app.watch(id, () => {}, retry.start);
  await app.idle(id);
  const saved = app.get(id);
  assert.deepEqual(
    present(saved.failures).map((f) => f.stage),
    ["connect", "runtime"],
  );
  assert.doesNotMatch(JSON.stringify(saved), /PRIVATE_MARKER|Check access/);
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
        research: (dir: string) => createResearch({ dir }),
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
