import { caseState } from "../checks/fixtures/cases.ts";
import type { InvestigationEvent } from "./events.ts";
import { capture } from "./observation.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { append, register, revise } from "./investigation.ts";
import { canSpend, totalCost } from "./spending.ts";

test("a correction invalidates dependent evidence and keeps incurred costs", () => {
  const at = "2026-01-01T00:00:00.000Z";
  const state = caseState({ modelCost: 0.25, budget: 1 });
  append(
    state,
    { id: "claim", type: "claim", title: "Airport operations" },
    at,
  );
  const source = register(
    state,
    "claim",
    {
      title: "North Bay log",
      key: "log",
      cost: 0.25,
      text: "Operations log",
      origin: "upload",
      at,
    },
    "source",
    at,
  );
  append(
    state,
    {
      type: "passage",
      parent: source.id,
      id: "quote",
      title: "Log excerpt",
      quote: "Operations log",
    },
    at,
  );
  append(
    state,
    {
      type: "finding",
      id: "finding",
      parent: "claim",
      links: ["quote"],
      title: "Log evidence",
      relation: "supports",
    },
    at,
  );
  append(
    state,
    {
      type: "report",
      id: "report",
      parent: "claim",
      links: ["finding"],
      title: "Report",
      classification: "Supported",
    },
    at,
  );
  revise(state, source.id, "outdated");
  assert.deepEqual(
    state.events.map((e) => e.status),
    [undefined, undefined, undefined, "outdated", "outdated"],
  );
  assert.equal(source.original, undefined);
  state.cost = 0;
  assert.equal(canSpend(state, 0.51), false);
  state.cost = totalCost(state);
  assert.equal(state.cost, 0.5);
  assert.ok(canSpend(state, 0.5));
  assert.ok(!canSpend(state, 0.51));
});

test("extraction plans a timestamped observation and assertions without changing the case", () => {
  const at = "2026-01-01T00:00:00.000Z";
  const source: InvestigationEvent<"source"> = {
    id: "source",
    type: "source",
    title: "Traffic log",
    parent: "claim",
    origin: "upload",
    capturedAt: at,
    at,
  };
  const state = caseState({
    events: [source],
    documents: {
      source: {
        title: source.title,
        at,
        origin: "upload",
        text: "Traffic rose 60%.",
      },
    },
  });
  Object.freeze(state.events);
  const result = capture(
    state,
    source,
    {
      title: "Traffic",
      quote: "Traffic rose 60%.",
      assertions: [
        {
          title: "Traffic rose 60%.",
          frame: "comparison",
          roles: { change: "60%", measure: "Traffic" },
        },
      ],
    },
    at,
  );
  const [observation, assertion] = result.events;
  assert.equal(observation.at, at);
  assert.equal(assertion.parent, observation.id);
  assert.equal(result.reply.assertions[0].at, at);
  assert.equal(state.updatedAt, undefined);
});
