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
