import { z } from "zod";
import type { Research, Session } from "./session.ts";
import type { Document, Investigation } from "../domain/events.ts";
import {
  caseState,
  encodeReply,
  fixtureResearch,
  fixtureSession,
} from "../checks/fixtures/cases.ts";
import { restoreHistory } from "../domain/history.ts";
import { revise } from "../domain/investigation.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { actions } from "./actions.ts";
test("a research adapter supplies its own estimate and the same action replays without dispatch", async () => {
  const state = investigation();
  let calls = 0;
  const session = fixtureSession(state, {
    save() {},
    canSpend(amount) {
      assert.equal(amount, 0.25);
      return true;
    },
    research: fixtureResearch({
      prices: { search: 0.25, read: 0 },
      async search() {
        calls++;
        assert.equal(state.events[1].cost, 0.25);
        return { results: [], cost: 0.1 };
      },
    }),
  });
  const execute = actions(session, encodeReply);
  const search = () =>
    execute(
      "search",
      { parent: "claim", query: "airport", purpose: "Check flights" },
      "abc",
    );
  const result = await search();
  assert.equal(
    z.object({ cost: z.number() }).parse(JSON.parse(result.output[0].text))
      .cost,
    0.1,
  );
  assert.deepEqual(await search(), result);
  assert.equal(calls, 1);
});

test("concurrent deliveries of a task share its reply without declaring interruption", async () => {
  const state = investigation();
  const search =
    Promise.withResolvers<Awaited<ReturnType<Research["search"]>>>();
  let calls = 0;
  const execute = actions(
    fixtureSession(state, {
      research: fixtureResearch({
        prices: { search: 1, read: 0 },
        search() {
          calls++;
          return search.promise;
        },
      }),
    }),
    encodeReply,
  );
  const dispatch = () =>
    execute(
      "search",
      { parent: "claim", query: "airport", purpose: "Find flights" },
      "same",
    );
  const one = dispatch(),
    two = dispatch();
  search.resolve({ results: [], cost: 0.2 });
  assert.deepEqual(await one, await two);
  assert.equal(state.uncertain, undefined);
  assert.equal(calls, 1);
  assert.deepEqual(await dispatch(), await one);
});

test("recovering a reserved operation preserves stopped and corrected threads", async () => {
  for (const status of ["stopped", "outdated", "pending"]) {
    const state = investigation();
    state.events.push({
      id: "read",
      type: "note",
      parent: "claim",
      title: "Flight log",
      at: "2026-01-01",
      status,
      cost: 1,
    });
    state.operations.retry = { id: "read" };
    const execute = actions(fixtureSession(state), encodeReply);
    const reply = await execute(
      "read",
      { parent: "claim", url: "https://example.test", purpose: "Flight log" },
      "retry",
    );
    assert.equal(reply.isError, true);
    assert.equal(
      state.events[1].status,
      status === "pending" ? "interrupted" : status,
    );
    assert.equal(state.uncertain, true);
    assert.deepEqual(
      await execute(
        "read",
        { parent: "claim", url: "https://example.test", purpose: "Flight log" },
        "retry",
      ),
      reply,
    );
  }
});

test("a budget stop prevents dispatch of later cheaper operations in the same run", async () => {
  const state = investigation();
  let reads = 0;
  const execute = actions(
    fixtureSession(state, {
      canSpend: (amount) => amount === 0,
      research: fixtureResearch({
        prices: { search: 1, read: 0 },
        read: async () => {
          reads++;
          throw Error("unexpected");
        },
      }),
    }),
    encodeReply,
  );
  const args = { parent: "claim", purpose: "flight status" };
  assert.equal(
    (await execute("search", { ...args, query: "Airport" }, "one")).isError,
    true,
  );
  assert.equal(
    (await execute("read", { ...args, url: "https://example.test" }, "two"))
      .isError,
    true,
  );
  assert.equal(reads, 0);
});

function investigation() {
  return caseState({
    events: [
      { id: "claim", type: "claim", title: "Airport open?", at: "2026-01-01" },
    ],
  });
}
const query = { parent: "claim", query: "airport", purpose: "Check flights" };
const research = fixtureResearch({
  prices: { search: 0.25, read: 0 },
  async search() {
    return { results: [], cost: 0.1 };
  },
});
function executor(state: Investigation, overrides: Partial<Session> = {}) {
  return actions(
    fixtureSession(state, { research, ...overrides }),
    encodeReply,
  );
}
for (const status of ["stopped", "outdated"] as const) {
  test("recovery keeps " + status + " research closed", async () => {
    const state = investigation();
    const first = executor(state)("search", query, "one");
    const search = state.events.at(-1);
    assert.ok(search);
    revise(state, search.id, status);
    const restart = restoreHistory(structuredClone(state));
    await first;
    const run = executor(restart);
    const reply = await run("search", query, "one");
    assert.equal(reply.isError, true);
    assert.equal(restart.events.at(-1)?.status, status);
    assert.equal(restart.uncertain, true);
    assert.equal(
      (await run("search", { ...query, parent: search.id }, "two")).isError,
      true,
    );
  });
}

test("a parallel checkpoint cannot cause a second prior source copy", async () => {
  const state = investigation();
  const args = { ...query, caseId: "previous", sourceId: "source" };
  const copying = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let saved: Investigation | undefined,
    copies = 0;
  const ports = {
    save() {
      saved = structuredClone(state);
    },
    recall: () => [{ id: args.caseId }],
    async copy() {
      copies++;
      copying.resolve();
      await release.promise;
      return {
        title: "Airport register",
        text: "Open",
        origin: "upload",
        at: "2026-01-01",
      };
    },
  };
  const run = executor(state, ports);
  const first = run("prior", args, "copy");
  await copying.promise;
  await run("search", query, "other");
  assert.ok(saved);
  const restart = restoreHistory(saved);
  release.resolve();
  assert.equal((await first).isError, false);
  const replay = executor(restart, { ...ports, save() {} });
  const result = await replay("prior", args, "copy");
  assert.equal(copies, 1);
  assert.equal(result.isError, true);
  assert.equal(
    restart.events.filter((e) => e.title === "Earlier investigations").length,
    1,
  );
  assert.deepEqual(await replay("prior", args, "copy"), result);
});

test("a superseded copy records the source but never offers it as current evidence", async () => {
  const state = investigation();
  const copying = Promise.withResolvers<void>(),
    release = Promise.withResolvers<Document>();
  const run = executor(state, {
    recall: () => [{ id: "previous" }],
    copy() {
      copying.resolve();
      return release.promise;
    },
  });
  const first = run(
    "prior",
    { ...query, caseId: "previous", sourceId: "source" },
    "copy",
  );
  await copying.promise;
  revise(state, "claim", "outdated");
  release.resolve({
    title: "Airport register",
    text: "Open",
    origin: "upload",
    at: "2026-01-01",
  });
  const reply = await first;
  assert.equal(state.events.at(-1)?.status, "outdated");
  assert.equal(reply.isError, true);
});
