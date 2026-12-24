import { restoreHistory } from "../domain/history.ts";
import { revise } from "../domain/investigation.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { actions } from "./actions.ts";
test("a research adapter supplies its own estimate and the same action replays without dispatch", async () => {
  const state = { events: [{ id: "claim", type: "claim" }], operations: {} };
  let calls = 0;
  const session = {
    state,
    save() {},
    canSpend(amount) {
      assert.equal(amount, 0.25);
      return true;
    },
    research: {
      prices: { search: 0.25 },
      async search() {
        calls++;
        assert.equal(state.events[1].cost, 0.25);
        return { results: [], cost: 0.1 };
      },
    },
  };
  const execute = actions(session, (value, error) => ({ value, error }));
  const search = () =>
    execute(
      "search",
      { parent: "claim", query: "airport", purpose: "Check flights" },
      "abc",
    );
  const result = await search();
  assert.equal(result.value.cost, 0.1);
  assert.deepEqual(await search(), result);
  assert.equal(calls, 1);
});

test("concurrent deliveries of a task share its reply without declaring interruption", async () => {
  const state = { events: [{ id: "claim", type: "claim" }], operations: {} };
  const search = Promise.withResolvers();
  let calls = 0;
  const execute = actions(
    {
      state,
      save() {},
      canSpend: () => true,
      research: {
        prices: { search: 1 },
        search() {
          calls++;
          return search.promise;
        },
      },
    },
    (value, error) => ({ value, error }),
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
    const state = {
      events: [
        { id: "claim", type: "claim" },
        { id: "read", type: "note", parent: "claim", status, cost: 1 },
      ],
      operations: { retry: { id: "read" } },
    };
    const execute = actions({ state, save() {} }, (value, error) => ({
      value,
      error,
    }));
    const reply = await execute("read", { parent: "claim" }, "retry");
    assert.equal(reply.error, true);
    assert.equal(
      state.events[1].status,
      status === "pending" ? "interrupted" : status,
    );
    assert.equal(state.uncertain, true);
    assert.deepEqual(
      await execute("read", { parent: "claim" }, "retry"),
      reply,
    );
  }
});

test("a budget stop prevents dispatch of later cheaper operations in the same run", async () => {
  const state = { events: [{ id: "claim", type: "claim" }], operations: {} };
  let reads = 0;
  const execute = actions(
    {
      state,
      save() {},
      canSpend: (amount) => amount === 0,
      diagnostics: { safeMessage: (_, e) => e.message },
      research: {
        prices: { search: 1 },
        read: async () => {
          reads++;
          throw Error("unexpected");
        },
      },
    },
    (value, error) => ({ value, error }),
  );
  const args = { parent: "claim", purpose: "flight status" };
  assert.equal((await execute("search", args, "one")).error, true);
  assert.equal((await execute("read", args, "two")).error, true);
  assert.equal(reads, 0);
});

function investigation() {
  return {
    events: [{ id: "claim", type: "claim" }],
    operations: {},
    documents: {},
    modelCost: 0,
  };
}
const encode = (value, error) => ({ value, error });
const query = { parent: "claim", query: "airport", purpose: "Check flights" };
const research = {
  prices: { search: 0.25 },
  async search() {
    return { results: [], cost: 0.1 };
  },
};
function executor(state, overrides = {}) {
  return actions(
    {
      state,
      research,
      save() {},
      canSpend: () => true,
      diagnostics: { safeMessage: (_name, error) => error.message },
      ...overrides,
    },
    encode,
  );
}
for (const status of ["stopped", "outdated"]) {
  test("recovery keeps " + status + " research closed", async () => {
    const state = investigation();
    const first = executor(state)("search", query, "one");
    const search = state.events.at(-1);
    revise(state, search.id, status);
    const restart = restoreHistory(structuredClone(state));
    await first;
    const run = executor(restart);
    const reply = await run("search", query, "one");
    assert.equal(reply.error, true);
    assert.equal(restart.events.at(-1).status, status);
    assert.equal(restart.uncertain, true);
    assert.equal(
      (await run("search", { ...query, parent: search.id }, "two")).error,
      true,
    );
  });
}

test("a parallel checkpoint cannot cause a second prior source copy", async () => {
  const state = investigation();
  const args = { ...query, caseId: "previous", sourceId: "source" };
  const copying = Promise.withResolvers();
  const release = Promise.withResolvers();
  let saved,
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
      return { title: "Airport register", text: "Open" };
    },
  };
  const run = executor(state, ports);
  const first = run("prior", args, "copy");
  await copying.promise;
  await run("search", query, "other");
  const restart = restoreHistory(saved);
  release.resolve();
  assert.equal((await first).error, false);
  const replay = executor(restart, { ...ports, save() {} });
  const result = await replay("prior", args, "copy");
  assert.equal(copies, 1);
  assert.equal(result.error, true);
  assert.equal(
    restart.events.filter((e) => e.title === "Earlier investigations").length,
    1,
  );
  assert.deepEqual(await replay("prior", args, "copy"), result);
});

test("a superseded copy records the source but never offers it as current evidence", async () => {
  const state = investigation();
  const copying = Promise.withResolvers(),
    release = Promise.withResolvers();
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
  release.resolve({ title: "Airport register", text: "Open" });
  const reply = await first;
  assert.equal(state.events.at(-1).status, "outdated");
  assert.equal(reply.error, true);
});
