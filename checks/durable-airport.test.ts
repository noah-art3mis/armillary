import type { TestContext } from "vitest";
import type { Message } from "@earendil-works/pi-ai";
import { present } from "./fixtures/present.ts";
import { toolText } from "./fixtures/messages.ts";
// Can one investigator accept a correction while two sources are in flight,
// stop just one thread and preserve the original questions across reopen?
import { test } from "vitest";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openAirport } from "./durable-airport.ts";

function scratch(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "armillary-airport-"));
  t.onTestFinished(() => rmSync(dir, { recursive: true }));
  return join(dir, "case.sqlite");
}

test("a late bulletin cannot reopen cargo or answer the corrected question", async (t) => {
  const db = scratch(t);
  const calls: string[] = [];
  const bulletin = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  const logged = Promise.withResolvers<void>();
  const turns: Message[][] = [];
  const airport = await openAirport(db, {
    repeatStoppedRequest: true,
    onTurn: (messages) => turns.push(messages),
    async read(id) {
      calls.push(id);
      if (id === "bulletin") {
        started.resolve();
        await bulletin.promise;
      }
    },
    onResult: (id) => {
      if (id === "log") logged.resolve();
    },
  });
  try {
    const run = await airport.start();
    await Promise.race([
      Promise.all([started.promise, logged.promise]),
      run.wait().then((result) => assert.fail(JSON.stringify(result))),
    ]);
    await airport.correct("13 May");
    await airport.stop("cargo");
    bulletin.resolve();
    assert.equal((await run.wait()).status, "done");
    assert.equal(turns.length, 3);
    const retry = turns[2]
      .filter((m) => m.role === "toolResult")
      .find((m) => m.toolCallId === "retry-cargo");
    assert.equal(toolText(present(retry)), "stopped");
    assert.match(JSON.stringify(turns[1]), /13 May/);
    assert.match(JSON.stringify(turns[1]), /Stop checking cargo/);
    const late = turns[1]
      .filter((m) => m.role === "toolResult")
      .find((m) => m.toolCallId === "bulletin");
    assert.equal(toolText(present(late)), "stopped");
    assert.deepEqual(calls.sort(), ["bulletin", "log"]);
    const state = await airport.snapshot();
    assert.equal(state.date, "13 May");
    assert.deepEqual(state.stopped, ["cargo"]);
    assert.deepEqual(
      state.results.map((r) => [r.id, r.thread, r.date, r.status]),
      [
        ["log", "operations", "12 May", "outdated"],
        ["bulletin", "cargo", "12 May", "stopped"],
      ],
    );
    assert.match(state.results[0].quote, /NB24/);
    assert.match(state.results[1].purpose, /cargo/);
    for (const result of state.results)
      console.info(
        result.purpose + " " + result.quote + " (" + result.status + ")",
      );
    console.info("Cargo inquiry stopped. The retry never reached the source.");
    assert.deepEqual(
      state.history.map((e) => e.type),
      ["start", "result", "correct", "stop", "result", "blocked"],
    );
  } finally {
    bulletin.resolve();
    await airport.close();
  }
});

test("a crashed case stays inert until Resume and never repeats an uncertain read", async (t) => {
  const db = scratch(t);
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  execFileSync(process.execPath, [
    fileURLToPath(new URL("./fixtures/interrupt-airport.ts", import.meta.url)),
    db,
  ]);
  const calls: string[] = [];
  const turns: Message[][] = [];
  const hooks: Parameters<typeof openAirport>[1] = {
    read: (id) => calls.push(id),
    onTurn: (messages) => turns.push(messages),
    onResult: () => {},
  };
  const viewer = await openAirport(db, { ...hooks, readOnly: true });
  try {
    assert.deepEqual(
      (await viewer.snapshot()).results.map((r) => r.id),
      ["log"],
    );
    await assert.rejects(viewer.correct("14 May"));
    await assert.rejects(viewer.resume());
  } finally {
    await viewer.close();
  }
  assert.equal(turns.length, 0);
  const writer = await openAirport(db, hooks);
  try {
    assert.equal(turns.length, 0);
    await assert.rejects(writer.stop("cargo"), /Resume/);
    await assert.rejects(writer.correct("14 May"), /Resume/);
    await assert.rejects(writer.start(), /already started/);
    await writer.resume();
    assert.equal(turns.length, 1);
    const results = turns[0].filter((m) => m.role === "toolResult");
    assert.equal(
      results.find((m) => m.toolCallId === "bulletin")?.isError,
      true,
    );
    assert.match(
      JSON.stringify(results.find((m) => m.toolCallId === "bulletin")),
      /Outcome unknown/,
    );
    assert.match(
      JSON.stringify(results.find((m) => m.toolCallId === "log")),
      /NB24/,
    );
    assert.deepEqual(calls, []);
    const state = await writer.snapshot();
    assert.equal(state.date, "13 May");
    assert.equal(state.history.at(-1)?.type, "interrupted");
    const interruption = state.history.at(-1);
    assert.ok(interruption?.type === "interrupted");
    assert.equal(interruption.id, "bulletin");
    assert.equal(state.results[0].status, "outdated");
    console.info(
      "Resume restored the saved flight log. The bulletin outcome remains unknown. No repeat reads.",
    );
    assert.deepEqual(
      (await writer.snapshot()).results.map((r) => r.id),
      ["log"],
    );
  } finally {
    await writer.close();
  }
});

test("looking up a missing case cannot create a database", async (t) => {
  const db = scratch(t);
  await assert.rejects(
    async () => {
      const viewer = await openAirport(db, {
        readOnly: true,
        read: () => assert.fail("Unexpected read"),
        onTurn: () => assert.fail("Unexpected turn"),
        onResult: () => assert.fail("Unexpected result"),
      });
      await viewer.close();
    },
    { code: "ENOENT" },
  );
  assert.equal(existsSync(db), false);
});
