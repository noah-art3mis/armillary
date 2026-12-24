import { test } from "vitest";
import assert from "node:assert/strict";
import { evaluate } from "./investigation.js";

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
  { type: "observation", id: "p", parent: "s", quote: "North Bay" },
  { type: "assertion", id: "a1", parent: "p", links: ["p"] },
  { type: "finding", id: "f", links: ["a1"] },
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
      type: "observation",
      id: "earlier",
      parent: "s",
      quote: "First mentioned in May",
    },
    {
      type: "assertion",
      id: "origin-assertion",
      parent: "earlier",
      links: ["earlier"],
    },
    { type: "finding", id: "origin", links: ["origin-assertion", "f"] },
    { type: "report", id: "r2", links: ["origin"], classification: gold.label },
  ];
  assert.deepEqual(evaluate({ events, status: "done" }, gold).followups, [
    {
      message: "u",
      before: "r",
      after: "r2",
      addedObservations: ["earlier"],
      changed: false,
    },
  ]);
  assert.throws(() => evaluate({ events }, gold, { report: "r" }));
});

test("an undated reference leaves the date comparison unrated and reports review outcomes", () => {
  const state = {
    status: "done",
    events: [
      ...first,
      {
        id: "e8",
        parent: "claim",
        actor: "reviewer",
        type: "note",
        review: { draft: { classification: "Supported" }, blocked: true },
      },
    ],
  };
  const grade = evaluate(state, { ...gold, claim_date: null });
  assert.equal(grade.datePreserved, null);
  assert.deepEqual(grade.reviews, [{ draft: "Supported", blocked: true }]);
});

test("replacing an outdated finding does not make its original citation new", () => {
  const events = structuredClone(first);
  for (const e of events) if (["f", "r"].includes(e.id)) e.status = "outdated";
  events.push(
    { id: "u", type: "correction", actor: "user", parent: "f" },
    { type: "finding", id: "f2", links: ["a1"] },
    { type: "report", id: "r2", links: ["f2"], classification: gold.label },
  );
  assert.deepEqual(
    evaluate({ events, status: "done" }, gold).followups[0].addedObservations,
    [],
  );
});
