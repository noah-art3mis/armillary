import test from "node:test";
import assert from "node:assert/strict";
import { journal, assessment } from "./journal.js";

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
