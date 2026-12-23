import test from "node:test";
import assert from "node:assert/strict";
import { evaluate, screen } from "./investigation.js";

const claim = {
  id: "claim",
  type: "claim",
  title: "Port receipts fell 60%.",
  time: "2020-10-01",
};
const gold = {
  claim: claim.title,
  claim_date: "1-10-2020",
  label: "Not Enough Evidence",
  questions: [{ question: "Which port?" }, { question: "Which period?" }],
};
const first = [
  claim,
  { type: "source", id: "s", url: "https://example.org/ledger" },
  { type: "passage", id: "p", parent: "s", quote: "North Bay" },
  { type: "finding", id: "f", links: ["p"] },
  { type: "gap", id: "g", title: "No comparison period" },
  { type: "report", id: "r", links: ["f", "g"], classification: gold.label },
];
test("why this port? a correct label alone cannot establish scope or coverage", () => {
  const state = { events: first, status: "done" };
  assert.equal(evaluate(state, gold).supported, null);
  const grade = evaluate(state, gold, {
    report: "r",
    scope: false,
    questions: [["p"], []],
    supported: { f: false },
    ignoredGaps: ["g"],
  });
  assert.equal(grade.correct, true);
  assert.equal(grade.datePreserved, true);
  assert.equal(grade.coverage, 0.5);
  assert.equal(grade.scope, false);
  assert.equal(grade.supported, 0);
  assert.deepEqual(grade.ignoredGaps, ["g"]);
  assert.throws(() =>
    evaluate(state, gold, { report: "r", questions: [["s"], []] }),
  );
  assert.throws(() =>
    evaluate(state, gold, { report: "r", supported: { unknown: true } }),
  );
});
test("pursuing an origin lead measures new citations separately from a changed verdict", () => {
  const events = [
    ...first,
    {
      id: "q",
      type: "message",
      intent: "question",
      actor: "user",
      title: "Why this port?",
    },
    { id: "a", type: "note", parent: "q", actor: "investigator" },
    {
      id: "u",
      type: "instruction",
      actor: "user",
      title: "Trace the first mention",
    },
    {
      type: "passage",
      id: "earlier",
      parent: "s",
      quote: "First mentioned in May",
    },
    { type: "finding", id: "origin", links: ["earlier", "f"] },
    { type: "report", id: "r2", links: ["origin"], classification: gold.label },
  ];
  assert.deepEqual(evaluate({ events, status: "done" }, gold).followups, [
    {
      message: "u",
      before: "r",
      after: "r2",
      addedPassages: ["earlier"],
      changed: false,
    },
  ]);
  assert.throws(() => evaluate({ events }, gold, { report: "r" }));
});
test("batch screening keeps every result addressable and distinguishes context from central evidence", async () => {
  const results = [{ url: "a" }, { url: "b" }, { url: "c" }];
  const ranked = await screen(
    claim,
    { query: "receipts", results },
    async (stage, data) => {
      assert.equal(stage, "relevance");
      assert.deepEqual(Object.values(data.results), results);
      return {
        stopReason: "stop",
        content: [{ type: "text", text: '{"grades":{"1":2,"2":1,"0":0}}' }],
        usage: { totalTokens: 30 },
      };
    },
  );
  assert.deepEqual(
    ranked.ranked.map((r) => [r.index, r.grade]),
    [
      [1, 2],
      [2, 1],
      [0, 0],
    ],
  );
  assert.equal(ranked.usage.totalTokens, 30);
  await assert.rejects(
    screen(claim, { results }, async () => ({
      stopReason: "stop",
      content: [{ type: "text", text: '{"grades":{"0":0}}' }],
    })),
  );
});
