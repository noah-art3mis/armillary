import { assessment } from "../projections/assessment.js";
import test from "node:test";
import assert from "node:assert/strict";
import { mapEvents } from "./events.js";
import { journal, outcome, logText } from "./journal.js";

test("only a completed investigation with an active report shows a verdict", () => {
  const report = {
    type: "report",
    title: "Cargo flights continued",
    classification: "Refuted",
  };
  const state = { status: "done", events: [report] };
  assert.equal(outcome(state), "Refuted");
  for (const status of ["running", "paused", "failed"])
    assert.equal(outcome({ ...state, status }), status);
  for (const status of ["outdated", "stopped"])
    assert.equal(
      outcome({ ...state, events: [{ ...report, status }] }),
      "Provisional assessment",
    );
  assert.equal(outcome({ ...state, events: [] }), "Provisional assessment");
});

test("routine recordkeeping stays in activity while interpretations stay in the main log", () => {
  const updates = [
    "Now filing the advisory report linked to the findings.",
    "I have the core record. Let me record findings.",
    "Let me fix the citations by quoting the exact passages from the saved sources.",
    "Let me check the alternative reading – whether the closure applied only to passengers – and record it as a note.",
    "Let me record findings. Cargo departed at noon.",
  ].map((detail, i) => ({
    id: String(i),
    type: "note",
    actor: "investigator",
    title: "Investigator",
    detail,
  }));
  assert.deepEqual(
    journal(updates).map((row) => row.event),
    updates.slice(3),
  );
  assert.equal(journal(updates, true).length, updates.length);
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
  assert.deepEqual(pending.leads, []);
  assert.equal(assessment([...events, current]).verdict, current);
});
import { reportText } from "./journal.js";
test("older whitespace turns stay out of log and graph without renumbering or inventing a verdict", () => {
  const root = { id: "claim", type: "claim", title: "Closed?" };
  const blank = {
    id: "e1",
    actor: "investigator",
    type: "note",
    title: "Investigator",
    parent: "claim",
    detail: "\n ",
  };
  const reply = { ...blank, id: "e2", detail: "## Answer\nNo evidence." };
  const events = [root, blank, reply];
  assert.deepEqual(
    journal(events, true).map((r) => r.event.id),
    ["claim", "e2"],
  );
  const cards = mapEvents(events, new Set(["claim"]));
  assert.ok(!cards.e1);
  assert.equal(cards.e2.code, "03");
  const state = { title: "Closed?", status: "done", events };
  assert.match(reportText(state), /No evidence/);
  assert.doesNotMatch(
    reportText({ ...state, status: "running" }),
    /No evidence/,
  );
  assert.equal(outcome(state), "Provisional assessment");
});
test("a previous question does not hide a later provisional answer to a correction", () => {
  const question = { actor: "user", type: "message", intent: "question" };
  const correction = {
    actor: "user",
    type: "correction",
    intent: "correction",
  };
  const reply = {
    actor: "investigator",
    type: "note",
    title: "Investigator",
    detail: "Cargo continued.",
  };
  const state = { status: "done", title: "Closed?", events: [question, reply] };
  assert.doesNotMatch(reportText(state), /Cargo continued/);
  state.events.push(correction, reply);
  assert.match(reportText(state), /Cargo continued/);
});
test("report and timeline keep the explanation while removing only matching verdict labels", () => {
  const event = Object.freeze({
    type: "report",
    classification: "Refuted",
    title: "Verdict: claim refuted – cargo flights continued",
    detail: "CLASSIFICATION: Refuted.\n\nA cargo flight departed.",
  });
  assert.equal(logText(event).text, "Cargo flights continued");
  const copy = reportText({
    status: "done",
    title: "Airport closed",
    events: [event],
  });
  assert.match(copy, /^Cargo flights continued\n\nRefuted: “Airport closed”/);
  assert.match(copy, /A cargo flight departed/);
  assert.doesNotMatch(copy, /proposed verdict/i);
  assert.equal(copy.match(/Refuted/gi).length, 1);
  const mismatch = { ...event, classification: "Supported" };
  assert.equal(logText(mismatch).text, event.title);
  assert.match(
    reportText({ status: "done", title: "Airport", events: [mismatch] }),
    /CLASSIFICATION: Refuted/,
  );
});

test("report coverage counts repeated hits but only distinct result URLs opened", () => {
  const a = { url: "https://example.org/a" },
    b = { url: "https://example.org/b" };
  const state = {
    status: "done",
    title: "Airport",
    events: [
      { type: "search", results: [a, b] },
      { type: "search", results: [a] },
      { type: "source", ...a },
      { type: "source", ...a },
      { type: "source", url: "https://example.org/other" },
    ],
  };
  assert.match(
    reportText(state),
    /Searches 2 · Results 3 · Unique URLs 2 · Opened 1 of 2/,
  );
  assert.doesNotMatch(reportText({ ...state, events: [] }), /Searches/);
});
test("coverage matches saved documents across page fragments and keeps queries distinct", () => {
  const text = reportText({
    title: "Airport",
    status: "done",
    events: [
      {
        type: "search",
        results: ["?day=1#page=4", "?day=1#page=5", "?day=2"].map((suffix) => ({
          url: "https://example.org/log.pdf" + suffix,
        })),
      },
      { type: "source", url: "https://example.org/log.pdf?day=1" },
    ],
  });
  assert.match(text, /Results 3 · Unique URLs 2 · Opened 1 of 2/);
});
test("the report leads with its conclusion and recorded classification and never guesses from a finding or free text", () => {
  const verdict = {
    id: "v",
    type: "report",
    classification: "Refuted",
    title: "Cargo flights continued",
    detail: "The terminal closed.",
  };
  const state = { title: "Airport", status: "done", events: [verdict] };
  assert.ok(
    reportText(state).startsWith(
      "Cargo flights continued\n\nRefuted: “Airport”",
    ),
  );
  verdict.status = "outdated";
  assert.ok(reportText(state).startsWith("Unclassified"));
});
test("reports distinguish investigator proposals from links scraped from a source", () => {
  const proposed = {
    ...lead,
    id: "proposal",
    actor: "investigator",
    title: "Check cargo records",
  };
  const state = {
    title: "Closed?",
    status: "done",
    events: [question, read, source, lead, proposed],
  };
  assert.match(reportText(state), /Check cargo records/);
  assert.doesNotMatch(reportText(state), /Passenger schedule/);
  assert.deepEqual(journal(state.events)[1].leads, [lead]);
});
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

test("execution failures keep IDs in activity but share one update and never appear as evidence", () => {
  const root = { id: "claim", type: "claim", title: "Closed?" };
  const bad = {
    type: "execution",
    actor: "reader",
    title: "Rejected record",
    detail: "Read the source",
    parent: "claim",
  };
  const events = [
    root,
    { ...bad, id: "e1" },
    { ...bad, id: "e2" },
    { ...question, parent: "claim" },
  ];
  const grouped = journal(events);
  assert.equal(grouped.length, 3);
  assert.equal(grouped[1].errors.length, 2);
  assert.deepEqual(
    journal(events, true).map((r) => r.event.id),
    events.map((e) => e.id),
  );
  assert.deepEqual(Object.keys(mapEvents(events, new Set(["claim"]))), [
    "claim",
    "q",
  ]);
  assert.deepEqual(assessment(events).unresolved, [events.at(-1)]);
  assert.doesNotMatch(
    reportText({ status: "incomplete", events }),
    /Rejected record/,
  );
  assert.match(reportText({ status: "incomplete", events }), /Incomplete/i);
});
test("claim prefixes move into metadata only in the log, including on questions", () => {
  const text = "Cargo flights continued.";
  for (const type of ["claim", "question"]) {
    const event = Object.freeze({ type, title: "Claim to check: " + text });
    assert.deepEqual(logText(event), { role: "Claim to check", text });
    assert.equal(
      logText({ ...event, title: "Claim to check:" }).text,
      "Claim to check:",
    );
  }
  assert.deepEqual(logText(read), { role: "Read source", text: read.title });
  assert.deepEqual(logText(question), {
    role: "Question",
    text: question.title,
  });
  const message = {
    type: "message",
    actor: "user",
    intent: "question",
    title: "Claim to check: what does that mean?",
  };
  assert.deepEqual(logText(message), {
    role: "You · Question",
    text: message.title,
  });
});

test("a saved follow-up report leaves the original assessment intact and shows scope separately", () => {
  const events = [
    { id: "claim", type: "claim", title: "Traffic fell" },
    {
      id: "e1",
      type: "finding",
      parent: "claim",
      title: "Cargo fell",
      relation: "supports",
    },
    {
      id: "e2",
      type: "finding",
      parent: "claim",
      title: "North Bay",
      relation: "context",
    },
    {
      id: "e3",
      type: "report",
      parent: "claim",
      title: "Period unknown",
      classification: "Not Enough Evidence",
      links: ["e2", "e1"],
    },
  ];
  const state = { status: "done", title: "Traffic fell", events };
  const original = reportText(state);
  const ids = () => Object.keys(mapEvents(events, new Set(["claim", "e5"])));
  const before = ids();
  events.push(
    {
      id: "e4",
      parent: "claim",
      type: "message",
      actor: "user",
      title: "Where?",
      intent: "question",
    },
    { id: "e5", type: "question", parent: "e4", title: "Where?" },
    {
      id: "e6",
      type: "finding",
      parent: "e5",
      title: "Follow-up finding",
      relation: "context",
    },
    {
      id: "e7",
      type: "report",
      parent: "e5",
      title: "Answer",
      links: ["e6"],
      classification: "Supported",
    },
  );
  events.splice(
    events.length - 1,
    0,
    {
      id: "progress",
      type: "note",
      actor: "investigator",
      parent: "claim",
      title: "Investigator",
      detail: "Checking location.",
    },
    {
      id: "progress2",
      type: "note",
      actor: "investigator",
      parent: "claim",
      title: "Investigator",
      detail: "Another location.",
    },
  );
  assert.equal(reportText(state), original);
  assert.equal(assessment(events).verdict.id, "e3");
  assert.deepEqual(ids(), [...before, "e6"]);
  assert.match(
    original,
    /Context and scope\nNorth Bay[\s\S]*Findings and evidence\nCargo fell/,
  );
  assert.equal(journal(events).at(-1).event.id, "e7");
  events.push(
    {
      id: "e8",
      type: "instruction",
      actor: "user",
      title: "Reassess",
      parent: "claim",
    },
    { ...events[3], id: "e9" },
  );
  assert.equal(assessment(events).verdict.id, "e9");
});

test("report coverage distinguishes opened fact checks, saved documents and active evidence without searches", () => {
  const state = {
    title: "Airport",
    events: [
      {
        type: "source",
        title: "Fact-checking North Bay",
        url: "https://example.org/story",
        mime: "text/html",
      },
      {
        type: "source",
        title: "Log",
        mime: "application/pdf",
        origin: "upload",
      },
      { type: "source", title: "Notice", fromCase: "other" },
      { type: "passage" },
      { type: "finding", relation: "context" },
      { type: "finding", relation: "supports" },
      { type: "finding", status: "outdated" },
      { type: "gap" },
      {
        type: "report",
        title: "Advisory report: cargo flights continued",
        classification: "Refuted",
      },
    ],
  };
  const copy = reportText(state);
  assert.match(copy, /^Cargo flights continued/);
  assert.match(
    copy,
    /Documents 3 · PDFs 1 · Uploads 1 · Fact-checks \(title match\) 1 · Earlier cases consulted 1/,
  );
  assert.match(
    copy,
    /Passages 1 · Context findings 1 · Other findings 1 · Gaps 1/,
  );
  assert.doesNotMatch(copy, /Searches/);
});

test("a historical question cannot replace the report through a root-level record", () => {
  const events = [
    { id: "claim", type: "claim", title: "Airport" },
    { id: "e1", type: "gap", title: "Date unknown", parent: "claim" },
    {
      id: "e2",
      type: "report",
      parent: "claim",
      title: "Date unknown",
      links: ["e1"],
    },
    {
      id: "e3",
      type: "message",
      parent: "claim",
      actor: "user",
      intent: "question",
      title: "Why?",
    },
    {
      id: "e4",
      type: "report",
      parent: "claim",
      title: "Explanation",
      links: ["e1"],
    },
  ];
  assert.equal(assessment(events).verdict.id, "e2");
  assert.ok(assessment(events).conversation.has("e4"));
});

test("currency headlines and inline verdicts avoid boilerplate and title matches include publisher signatures", () => {
  const text = reportText({
    title: "New airport fee",
    status: "done",
    events: [
      { type: "source", title: "Airport fees unchanged – Full Fact" },
      {
        type: "report",
        title: "Advisory report: £5 fee ruled out",
        classification: "Refuted",
        detail: "Verdict: Refuted. The schedule has no fee.",
      },
    ],
  });
  assert.equal(
    logText({
      type: "report",
      title: "Advisory report: £5 fee ruled out",
      classification: "Refuted",
    }).text,
    "£5 fee ruled out",
  );
  assert.equal(
    logText({
      type: "report",
      title: "Advisory report (updated): origin of the airport claim",
      classification: "Refuted",
    }).text,
    "Origin of the airport claim",
  );
  assert.match(text, /^£5 fee ruled out/);
  assert.equal(text.match(/Refuted/g).length, 1);
  assert.match(text, /The schedule has no fee/);
  assert.match(text, /Fact-checks \(title match\) 1/);
});

test("a revised verdict replaces the previous card and log entry but replay retains both versions", () => {
  const claim = { id: "claim", type: "claim", title: "Closed" };
  const original = {
    id: "e1",
    type: "report",
    title: "Closed",
    parent: "claim",
    classification: "Supported",
  };
  const revised = {
    ...original,
    id: "e2",
    title: "Open",
    classification: "Refuted",
  };
  const events = [claim, original, revised];
  assert.deepEqual(Object.keys(mapEvents(events, new Set(["claim"]))), [
    "claim",
    "e2",
  ]);
  assert.deepEqual(
    journal(events).map((r) => r.event.id),
    ["claim", "e2"],
  );
  assert.deepEqual(
    journal(events, true).map((r) => r.event.id),
    ["claim", "e1", "e2"],
  );
  assert.deepEqual(assessment(events).previous, [original]);
  assert.deepEqual(Object.keys(mapEvents(events.slice(0, -1), new Set())), [
    "claim",
    "e1",
  ]);
});

test("an active resolution closes a gap and revising it reopens the gap", () => {
  const gap = { id: "g", type: "gap", title: "What time?" };
  const answer = { id: "a", type: "finding", title: "Noon", resolves: ["g"] };
  assert.deepEqual(assessment([gap, answer]).unresolved, []);
  assert.deepEqual(
    assessment([gap, { ...answer, status: "outdated" }]).unresolved,
    [gap],
  );
});

test("copying a finding includes the original quotation and URL once across shared assertions", async () => {
  const { reportText } = await import("./journal.js");
  const text = reportText({
    title: "Airport",
    status: "done",
    events: [
      { type: "claim", id: "claim", title: "Airport" },
      {
        type: "source",
        id: "s",
        title: "Flight log",
        url: "https://example.org/log",
      },
      {
        type: "observation",
        id: "o",
        parent: "s",
        title: "Flight",
        quote: "Cargo departed at noon.",
      },
      ...["a", "b"].map((id) => ({
        type: "assertion",
        id,
        title: "Flights continued",
        links: ["o"],
      })),
      {
        type: "finding",
        id: "f",
        title: "Open",
        relation: "supports",
        links: ["a", "b"],
      },
      {
        type: "report",
        id: "r",
        title: "Open",
        classification: "Supported",
        links: ["f"],
      },
    ],
  });
  assert.equal(text.split("Cargo departed at noon.").length, 2);
  assert.ok(text.includes("https://example.org/log"));
});

test("copied checks identify which comparison the finding assessed", () => {
  const text = reportText({
    title: "Revenue and expenses",
    status: "incomplete",
    events: [
      { type: "claim", id: "claim", title: "Revenue and expenses" },
      {
        type: "question",
        id: "q",
        title: "What changed?",
        scopes: [
          { title: "Income rose", frame: "comparison", missing: ["unit"] },
          { title: "Costs fell", frame: "comparison", missing: ["unit"] },
        ],
      },
      {
        type: "finding",
        id: "f",
        title: "Measure",
        links: [],
        checks: [
          {
            target: "q",
            scope: 1,
            role: "unit",
            status: "contextualized",
            value: "BRL",
            reason: "Printed in the heading.",
          },
        ],
      },
    ],
  });
  assert.match(text, /Costs fell.*BRL/);
  assert.ok(text.includes("Printed in the heading."));
  assert.doesNotMatch(text, /Income rose/);
});
