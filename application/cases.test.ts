import type { TestContext } from "vitest";
import type { Investigation } from "../domain/events.ts";
import type {
  Admission,
  CaseDependencies,
  Connection,
  Store,
} from "./session.ts";
import {
  caseState,
  fixtureDiagnostics,
  fixtureResearch,
  memoryStore,
} from "../checks/fixtures/cases.ts";
import * as publicationPolicy from "../adapters/research/publication.ts";

import { test } from "vitest";
import assert from "node:assert/strict";
import { createCases } from "./cases.ts";

test("a case runs, reopens and resumes through injected ports alone", async () => {
  const saved = new Map<string, Investigation>(),
    assets = new Set<string>(),
    calls: string[] = [];
  const store = memoryStore(saved);
  const open = () =>
    createCases({
      store,
      publicationPolicy,
      assets: {
        async allocate(id) {
          assets.add(id);
        },
        async remove(id) {
          assets.delete(id);
        },
        sources: () => fixtureResearch(),
      },
      settings: () => ({}),
      admit: (state) => ({
        connect: () => ({}),
        research: fixtureResearch,
        metered: false,
        release: () => calls.push("release"),
      }),
      async openInvestigator(session) {
        return {
          async steer() {
            assert.fail("Unexpected steering");
          },
          async run(input) {
            assert.ok(input);
            calls.push(input.content);
            delete session.state.pendingInput;
          },
          async close() {
            calls.push("close");
          },
        };
      },
      diagnostics: fixtureDiagnostics,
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
  const state = caseState({
    id: "saved",
    provider: "fixture",
    status: "paused",
    events: [
      { type: "claim", id: "claim", title: "Airport open?", at: "2026-01-01" },
    ],
  });
  const app = createCases({
    store: memoryStore(new Map([[state.id, state]])),
    assets: {
      async allocate() {},
      async remove() {},
      sources: () => fixtureResearch(),
    },
    publicationPolicy,
    diagnostics: fixtureDiagnostics,
    admit: () => assert.fail("Unexpected admission"),
    openInvestigator: () => assert.fail("Unexpected investigator"),
    settings: (provider) => ({ readOnly: provider === "fixture" }),
  });
  assert.equal(app.get(state.id).readOnly, true);
  assert.equal(app.exportCase(state.id).state.readOnly, true);
  await assert.rejects(app.act(state.id, { action: "resume" }), /read-only/);
  await app.close();
});

function lifecycle(
  t: TestContext,
  {
    connect = () => ({}),
    openInvestigator = async () => assert.fail("Unexpected investigator"),
    defer = false,
    remove = async () => {},
    close = () => {},
    allocate = async () => {},
    release,
  }: {
    connect?: Admission<Connection>["connect"];
    openInvestigator?: CaseDependencies<Connection>["openInvestigator"];
    defer?: boolean;
    remove?: CaseDependencies<Connection>["assets"]["remove"];
    close?: Store["close"];
    allocate?: CaseDependencies<Connection>["assets"]["allocate"];
    release?: Admission<Connection>["release"];
  },
) {
  const app = createCases({
    defer,
    publicationPolicy,
    store: { ...memoryStore(), close },
    assets: { allocate, remove, sources: () => fixtureResearch() },
    settings: () => ({}),
    admit: () => ({
      connect,
      release,
      research: fixtureResearch,
      metered: false,
    }),
    openInvestigator,
    diagnostics: fixtureDiagnostics,
  });
  t.onTestFinished(() => app.close());
  return app;
}
test("shutdown stops steering before close starts and does not publish a terminal state early", async (t) => {
  const closing = Promise.withResolvers<void>(),
    release = Promise.withResolvers<void>();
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
  const { id } = await app.create({ provider: "fixture", text: "Airport?" });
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
  const reconnect = Promise.withResolvers<Connection>();
  let connections = 0,
    opens = 0;
  const app = lifecycle(t, {
    connect: () => (++connections === 1 ? {} : reconnect.promise),
    openInvestigator: async () => {
      opens++;
      return {
        async run() {},
        async close() {},
        async steer() {
          assert.fail("Unexpected steering");
        },
      };
    },
  });
  const { id } = await app.create({ provider: "fixture", text: "Airport?" });
  await app.idle(id);
  await app.act(id, { action: "resume" });
  const paused = app.act(id, { action: "pause" });
  reconnect.resolve({});
  assert.equal((await paused).status, "paused");
  assert.equal(opens, 1);
});

test("deletion revokes an unclaimed start before asynchronous asset removal", async (t) => {
  let opens = 0;
  const assets = Promise.withResolvers<void>();
  const app = lifecycle(t, {
    defer: true,
    remove: () => assets.promise,
    openInvestigator: async () => {
      opens++;
      return {
        async run() {},
        async close() {},
        async steer() {
          assert.fail("Unexpected steering");
        },
      };
    },
  });
  const { id, start } = await app.create({
    provider: "fixture",
    text: "Airport?",
  });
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
  const running = Promise.withResolvers<void>(),
    stopped = Promise.withResolvers<void>();
  let opened = 0,
    closed = 0;
  const app = lifecycle(t, {
    defer: true,
    openInvestigator: async () => {
      opened++;
      return {
        async steer() {
          assert.fail("Unexpected steering");
        },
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
  const { id, start } = await app.create({
    provider: "fixture",
    text: "Airport?",
  });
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
  const assets = Promise.withResolvers<void>();
  let closures = 0;
  const app = lifecycle(t, {
    defer: true,
    remove: () => assets.promise,
    close: () => closures++,
  });
  const { id } = await app.create({ provider: "fixture", text: "Airport?" });
  const removal = assert.rejects(app.remove(id), /disk/);
  const first = app.close(),
    second = app.close();
  assets.reject(Error("disk"));
  await Promise.all([first, second, removal]);
  assert.equal(closures, 1);
});

test("shutdown drains accepted intake, including rollback when admission release fails", async (t) => {
  const allocation = Promise.withResolvers<void>(),
    started = Promise.withResolvers<void>();
  const calls: string[] = [];
  const app = lifecycle(t, {
    allocate() {
      started.resolve();
      return allocation.promise;
    },
    release() {
      calls.push("release");
      throw Error("billing");
    },
    async remove() {
      calls.push("remove");
    },
    close() {
      calls.push("close");
    },
  });
  const intake = assert.rejects(
    app.create({ provider: "fixture", text: "Airport?" }),
    /billing/,
  );
  await started.promise;
  const first = app.close(),
    second = app.close();
  await Promise.resolve();
  allocation.resolve();
  await Promise.all([intake, first, second]);
  assert.deepEqual(calls, ["release", "remove", "close"]);
});
