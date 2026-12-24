import assert from "node:assert/strict";
import type {
  Diagnostics,
  Research,
  Session,
  Store,
} from "../../application/session.ts";
import type { Investigation, Reply } from "../../domain/events.ts";

export function caseState(fields: Partial<Investigation> = {}): Investigation {
  return {
    id: "case",
    title: "Airport fixture",
    provider: "openrouter",
    events: [],
    documents: {},
    operations: {},
    modelCost: 0,
    tokens: 0,
    cost: 0,
    ...fields,
  };
}

export function memoryStore(saved = new Map<string, Investigation>()): Store {
  return {
    save(state) {
      saved.set(state.id, structuredClone(state));
    },
    load(id) {
      const state = saved.get(id);
      assert.ok(state, id);
      return structuredClone(state);
    },
    ids: () => [...saved.keys()],
    drop(id) {
      saved.delete(id);
    },
    titles: () => [...saved.values()].map(({ id, title }) => ({ id, title })),
    list: () => assert.fail("Unexpected list"),
    histories: () => assert.fail("Unexpected histories"),
    close() {},
  };
}

export const fixtureDiagnostics: Diagnostics = {
  incident(stage, error) {
    return assert.fail(stage + ": " + String(error));
  },
  safeMessage(_stage, error) {
    return error instanceof Error ? error.message : String(error);
  },
  runFailure(_session, stage, error) {
    return assert.fail(stage + ": " + String(error));
  },
};

export function fixtureResearch(fields: Partial<Research> = {}): Research {
  return {
    prices: { search: 0, read: 0 },
    async original() {
      return assert.fail("Unexpected original");
    },
    async upload() {
      return assert.fail("Unexpected upload");
    },
    async search() {
      return assert.fail("Unexpected search");
    },
    async read() {
      return assert.fail("Unexpected read");
    },
    ...fields,
  };
}

export function fixtureSession(
  state: Investigation,
  fields: Partial<Session> = {},
): Session {
  const controller = new AbortController();
  return {
    state,
    controller,
    signal: controller.signal,
    research: fixtureResearch(),
    diagnostics: fixtureDiagnostics,
    watchers: new Set(),
    metered: false,
    async copy() {
      return assert.fail("Unexpected copy");
    },
    recall: () => [],
    save() {},
    notify() {},
    canSpend: () => true,
    ...fields,
  };
}

export function encodeReply(value: unknown, isError: boolean): Reply {
  return { isError, output: [{ type: "text", text: JSON.stringify(value) }] };
}
