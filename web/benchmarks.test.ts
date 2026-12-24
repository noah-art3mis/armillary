import { sample as event, session } from "./test-data.ts";
import { transport } from "./transport.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { matchingCases, shuffled } from "./benchmarks.ts";
import { comparison } from "./reference.ts";

test("shuffling a search reorders only matching examples and keeps all cases", () => {
  const cases = [
    { id: "a", claim: "Airport closed" },
    { id: "b", claim: "Harbour closed" },
    { id: "airport-3", claim: "Passenger flights continued" },
  ];
  const matches = matchingCases(cases, " AIRPORT ");
  assert.deepEqual(matches, [0, 2]);
  const next = shuffled(cases, matches);
  assert.deepEqual(
    next.map((item) => item.id),
    ["airport-3", "b", "a"],
  );
  assert.deepEqual(matchingCases(next, ""), [0, 1, 2]);
});

test("only completed writable samples can reveal the benchmark comparison and only on request", async () => {
  const sample = {
    ...session,
    events: [event.claim, event.report],
    sampleId: "averitec-17",
    id: "north/bay",
    status: "done" as const,
  };
  const calls: string[] = [];
  const { api } = transport(
    (s) => s,
    async (path) => {
      calls.push(String(path));
      return Response.json({
        claim: session.title,
        label: "Supported",
        actual: "Refuted",
      });
    },
  );
  for (const state of [
    { ...sample, sampleId: undefined },
    { ...sample, status: "running" as const },
    { ...sample, readOnly: true },
  ]) {
    assert.equal(comparison(state, api, false), undefined);
  }
  const load = comparison(sample, api, false);
  assert.ok(load);
  assert.deepEqual(calls, []);
  assert.deepEqual(await load.load(new AbortController().signal), {
    claim: session.title,
    label: "Supported",
    actual: "Refuted",
  });
  assert.deepEqual(calls, ["/api/averitec/17"]);
});
