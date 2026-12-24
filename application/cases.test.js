import { test } from "vitest";
import assert from "node:assert/strict";
import { createCases } from "./cases.ts";

test("a case runs, reopens and resumes through injected ports alone", async () => {
  const saved = new Map(),
    assets = new Set(),
    calls = [];
  const store = {
    save: (state) => saved.set(state.id, structuredClone(state)),
    load: (id) => structuredClone(saved.get(id)),
    ids: () => [...saved.keys()],
    drop: (id) => saved.delete(id),
    close() {},
  };
  const open = () =>
    createCases({
      store,
      assets: {
        allocate: (id) => assets.add(id),
        remove: (id) => assets.delete(id),
        sources: () => ({}),
      },
      settings: () => ({}),
      admit: (state) => ({
        connect: () => ({}),
        research: () => ({}),
        release: () => calls.push("release"),
      }),
      async openInvestigator(session) {
        return {
          async run(input) {
            calls.push(input.content);
            delete session.state.pendingInput;
          },
          async close() {
            calls.push("close");
          },
        };
      },
      diagnostics: {
        incident(stage, error) {
          throw error;
        },
      },
    });
  const app = open();
  const { id } = await app.create({
    provider: "fixture",
    text: "Airport open?",
  });
  const first = await app.idle(id);
  assert.equal(first.status, "incomplete");
  assert.match(calls[0], /Airport open/);
  assert.deepEqual(calls.slice(1), ["close", "release"]);
  await app.close();
  const reopened = open();
  assert.deepEqual(reopened.get(id), first);
  assert.equal(calls.length, 3);
  await reopened.act(id, { action: "resume" });
  await reopened.idle(id);
  assert.match(calls[3], /Continue from the saved evidence/);
  await reopened.remove(id);
  assert.equal(saved.size, 0);
  assert.equal(assets.size, 0);
  await reopened.close();
});

test("read-only policy agrees for snapshots, exports and commands", async () => {
  const state = {
    id: "saved",
    provider: "fixture",
    status: "paused",
    events: [{ type: "claim", id: "claim" }],
    documents: {},
  };
  const app = createCases({
    store: { load: () => structuredClone(state), close() {} },
    assets: {},
    settings: (provider) => ({ readOnly: provider === "fixture" }),
  });
  assert.equal(app.get(state.id).readOnly, true);
  assert.equal(app.exportCase(state.id).state.readOnly, true);
  await assert.rejects(app.act(state.id, { action: "resume" }), /read-only/);
  await app.close();
});

function lifecycle(
  t,
  {
    connect = () => ({}),
    openInvestigator,
    defer = false,
    remove = () => {},
    close = () => {},
    allocate = () => {},
    release,
  },
) {
  const saved = new Map();
  const app = createCases({
    defer,
    store: {
      save: (s) => saved.set(s.id, structuredClone(s)),
      load: (id) => structuredClone(saved.get(id)),
      drop: (id) => saved.delete(id),
      close,
    },
    assets: { allocate, remove, sources: () => ({}) },
    settings: () => ({}),
    admit: () => ({ connect, release, research: () => ({}) }),
    openInvestigator,
    diagnostics: {
      incident(stage, error) {
        throw error;
      },
      runFailure(session, stage, error) {
        throw error;
      },
    },
  });
  t.onTestFinished(() => app.close());
  return app;
}
test("shutdown stops steering before close starts and does not publish a terminal state early", async (t) => {
  const closing = Promise.withResolvers(),
    release = Promise.withResolvers();
  const app = lifecycle(t, {
    openInvestigator: async () => ({
      async run() {},
      async close() {
        closing.resolve();
        await release.promise;
      },
      async steer() {
        throw Error("closed investigator");
      },
    }),
  });
  const { id } = await app.create({ text: "Airport?" });
  await closing.promise;
  try {
    assert.equal(app.get(id).status, "running");
    await assert.rejects(
      app.act(id, { action: "message", text: "More" }),
      /Resume/,
    );
    assert.equal(app.get(id).events.length, 1);
  } finally {
    release.resolve();
  }
  assert.equal((await app.idle(id)).status, "incomplete");
});

test("pausing a reconnect never opens another runtime", async (t) => {
  const reconnect = Promise.withResolvers();
  let connections = 0,
    opens = 0;
  const app = lifecycle(t, {
    connect: () => (++connections === 1 ? {} : reconnect.promise),
    openInvestigator: async () => {
      opens++;
      return { async run() {}, async close() {} };
    },
  });
  const { id } = await app.create({ text: "Airport?" });
  await app.idle(id);
  await app.act(id, { action: "resume" });
  const paused = app.act(id, { action: "pause" });
  reconnect.resolve({});
  assert.equal((await paused).status, "paused");
  assert.equal(opens, 1);
});

test("deletion revokes an unclaimed start before asynchronous asset removal", async (t) => {
  let opens = 0;
  const assets = Promise.withResolvers();
  const app = lifecycle(t, {
    defer: true,
    remove: () => assets.promise,
    openInvestigator: async () => {
      opens++;
      return { async run() {}, async close() {} };
    },
  });
  const { id, start } = await app.create({ text: "Airport?" });
  const removing = app.remove(id);
  try {
    app.watch(id, () => {}, start);
    assert.equal(app.busy(), false);
    await assert.rejects(app.act(id, { action: "resume" }));
  } finally {
    assets.resolve();
    await removing;
  }
  assert.equal(opens, 0);
});
test("only the newest deferred start can run, and disconnect closes once", async (t) => {
  const running = Promise.withResolvers(),
    stopped = Promise.withResolvers();
  let opened = 0,
    closed = 0;
  const app = lifecycle(t, {
    defer: true,
    openInvestigator: async () => {
      opened++;
      return {
        async run() {
          running.resolve();
          await stopped.promise;
        },
        async close() {
          closed++;
          stopped.resolve();
        },
      };
    },
  });
  const { id, start } = await app.create({ text: "Airport?" });
  await app.act(id, { action: "pause" });
  const next = await app.act(id, { action: "resume" });
  const old = app.watch(id, () => {}, start);
  assert.equal(app.busy(), false);
  const first = app.watch(id, () => {}, next.start);
  const second = app.watch(id, () => {}, next.start);
  await running.promise;
  old();
  first();
  assert.equal(closed, 0);
  second();
  const state = await app.act(id, { action: "pause" });
  assert.equal(state.status, "paused");
  assert.deepEqual([opened, closed], [1, 1]);
});

test("shutdown waits for a failed removal and still closes the store once", async (t) => {
  const assets = Promise.withResolvers();
  let closures = 0;
  const app = lifecycle(t, {
    defer: true,
    remove: () => assets.promise,
    close: () => closures++,
  });
  const { id } = await app.create({ text: "Airport?" });
  const removal = assert.rejects(app.remove(id), /disk/);
  const first = app.close(),
    second = app.close();
  assets.reject(Error("disk"));
  await Promise.all([first, second, removal]);
  assert.equal(closures, 1);
});

test("shutdown drains accepted intake, including rollback when admission release fails", async (t) => {
  const allocation = Promise.withResolvers(),
    started = Promise.withResolvers();
  const calls = [];
  const app = lifecycle(t, {
    allocate() {
      started.resolve();
      return allocation.promise;
    },
    release() {
      calls.push("release");
      throw Error("billing");
    },
    remove() {
      calls.push("remove");
    },
    close() {
      calls.push("close");
    },
  });
  const intake = assert.rejects(app.create({ text: "Airport?" }), /billing/);
  await started.promise;
  const first = app.close(),
    second = app.close();
  await Promise.resolve();
  allocation.resolve();
  await Promise.all([intake, first, second]);
  assert.deepEqual(calls, ["release", "remove", "close"]);
});
