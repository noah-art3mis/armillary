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
