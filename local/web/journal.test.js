import test from "node:test";
import assert from "node:assert/strict";
import { journal, assessment, outcome } from "./journal.js";

test("only a completed investigation with an active report shows a proposed verdict", () => {
  const report = { type: "report", title: "Cargo flights continued" };
  const state = { status: "done", events: [report] };
  assert.equal(outcome(state), report.title);
  for (const status of ["running", "paused", "failed"])
    assert.equal(outcome({ ...state, status }), status);
  for (const status of ["outdated", "stopped"])
    assert.equal(
      outcome({ ...state, events: [{ ...report, status }] }),
      "Provisional assessment",
    );
  assert.equal(outcome({ ...state, events: [] }), "Provisional assessment");
});

const question = { type: "question", id: "q", title: "Did flights leave?" };
const read = {
  type: "note",
  actor: "reader",
  parent: "q",
  id: "r",
  title: "Check departures",
  status: "complete",
};
const source = { type: "source", id: "s", parent: "r", title: "Departure log" };
const lead = {
  type: "lead",
  parent: "s",
  actor: "reader",
  id: "l",
  title: "Passenger schedule",
  status: "open",
};
test("keep parallel reads attached to their purposes and disclose automatic leads on demand", () => {
  const other = {
    ...read,
    id: "other",
    status: "failed",
    title: "Find the notice",
  };
  const events = [question, read, other, source, lead];
  const entries = journal(events);
  assert.deepEqual(
    entries.map((row) => row.event.id),
    ["q", "r", "other"],
  );
  assert.deepEqual(entries[1].sources, [source]);
  assert.deepEqual(entries[1].leads, [lead]);
  assert.deepEqual(entries[2].sources, []);
  assert.deepEqual(
    journal(events, true).map((row) => row.event),
    events,
  );
});
test("keep earlier verdicts separate from current evidence, unanswered questions and viable leads", () => {
  const old = { type: "report", id: "old", status: "outdated" };
  const current = { type: "report", id: "current" };
  const answered = { ...question, id: "answered" };
  const finding = { type: "finding", parent: "answered", id: "finding" };
  const gap = { type: "gap", id: "gap", title: "Missing notice" };
  const events = [
    old,
    question,
    answered,
    gap,
    lead,
    finding,
    { ...finding, status: "outdated", id: "stale", parent: "q" },
    { ...lead, status: "pursued", id: "taken" },
  ];
  const pending = assessment(events);
  assert.equal(pending.verdict, undefined);
  assert.deepEqual(pending.previous, [old]);
  assert.deepEqual(pending.unresolved, [question, gap]);
  assert.deepEqual(pending.findings, [finding]);
  assert.deepEqual(pending.leads, [lead]);
  assert.equal(assessment([...events, current]).verdict, current);
});
import { reportText } from "./journal.js";
test("a copied provisional assessment excludes an outdated verdict and retains evidence URLs", () => {
  const copy = reportText({
    title: "Airport",
    status: "done",
    events: [
      {
        type: "report",
        title: "Old verdict",
        detail: "All flights stopped",
        status: "outdated",
        id: "prior",
      },
      {
        type: "passage",
        title: "Log",
        quote: "Departed",
        id: "p",
        url: "https://example.org/log",
      },
      {
        type: "finding",
        title: "Cargo flight",
        detail: "Departure confirmed",
        id: "f",
        links: ["p"],
      },
    ],
  });
  assert.doesNotMatch(copy, /All flights stopped|Old verdict/);
  assert.match(copy, /Provisional assessment/);
  assert.match(copy, /Findings and evidence/);
  assert.match(copy, /https:\/\/example.org\/log/);
});
