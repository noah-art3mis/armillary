import { test } from "vitest";
import assert from "node:assert/strict";
import { score } from "./score.ts";
const url = "https://example.org/log";
const report = {
  claim: "Airport closed",
  verdict: "Refuted",
  initialVerdict: "Supported",
  language: "pt-BR",
  headline: "O aeroporto permaneceu aberto",
  labels: null,
  origin: null,
  facts: [
    {
      text: "Airport open",
      relation: "contradicts",
      relevance: 3,
      citations: [{ url, quote: "Airport open" }],
      challenge: "Check timezone",
      status: "checked",
    },
  ],
};
test("human grades stay separate from self checks and missing labels", () => {
  const m = score(report, {
    expected: "Refuted",
    relevant: [url, "https://example.org/second"],
    groups: [[url]],
    multiHop: [0],
    originCorrect: false,
    claimPreserved: true,
    unsupported: [],
    beforeIntervention: "Supported",
  });
  assert.equal(m.precision, 1);
  assert.equal(m.recall, 0.5);
  assert.equal(m.independentGroupsCovered, 1);
  assert.equal(m.successfulMultiHop, 1);
  assert.equal(m.originCorrect, false);
  assert.equal(m.claimPreserved, true);
  assert.equal(m.unsupportedFacts, 0);
  assert.equal(m.interventionDelta, 1);
  assert.equal(score(report).unsupportedFacts, null);
  assert.equal(
    score(
      { ...report, verdict: "Not Enough Evidence" },
      { expected: "Not Enough Evidence" },
    ).appropriateAbstention,
    true,
  );
  assert.throws(() => score(report, { unsupported: [4] }));
  assert.equal(
    score({ ...report, facts: [{ ...report.facts[0], status: "disputed" }] })
      .needsRevision,
    true,
  );
});
test("unknown human judgements stay null even when explicitly left blank", () => {
  assert.equal(
    score(report, { unsupported: null, expected: null }).correct,
    null,
  );
  assert.throws(() => score(report, { groups: [[url], [url]] }));
});
