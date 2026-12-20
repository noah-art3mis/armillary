import test from "node:test";
import assert from "node:assert/strict";
import { investigationReport } from "./report.js";
test("misses do not enter the report, grades one to three do", () => {
  const draft = {
    claim: "Claim",
    headline: "Correction",
    language: "en",
    labels: null,
    verdict: "Refuted",
    initialVerdict: "Supported",
    origin: null,
    facts: [0, 1, 2, 3].map((relevance) => ({
      relevance,
      text: String(relevance),
      status: "checked",
      challenge: "Check",
      citations: [],
      relation: "contextualizes",
    })),
  };
  const report = investigationReport.parse(draft);
  assert.deepEqual(
    report.facts.map((f) => f.relevance),
    [1, 2, 3],
  );
  for (const relevance of [-1, 4, 1.5])
    assert.throws(() =>
      investigationReport.parse({
        ...draft,
        facts: [{ ...draft.facts[0], relevance }],
      }),
    );
});
