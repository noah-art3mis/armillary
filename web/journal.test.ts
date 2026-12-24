import type { InvestigationEvent as Event } from "../domain/events.ts";
import { sample } from "./test-data.ts";
import { assessment } from "../projections/assessment.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { mapEvents } from "./events.ts";
import { outcome } from "./report-content.ts";
import { reportText } from "./report-text.ts";
import { journal, logText } from "./journal.ts";

test("only a completed investigation with an active report shows a verdict", () => {
  const report = {
    ...sample.report,

    title: "Cargo flights continued",
    classification: "Refuted" as const,
  };
  const state = { id: "airport", status: "done", events: [report] };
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

test("routine recordkeeping is hidden while interpretations stay in the main log", () => {
  const updates = [
    "Now filing the advisory report linked to the findings.",
    "I have the core record. Let me record findings.",
    "Let me fix the citations by quoting the exact passages from the saved sources.",
    "Let me check the alternative reading – whether the closure applied only to passengers – and record it as a note.",
    "Let me record findings. Cargo departed at noon.",
  ].map((detail, i) => ({
    ...sample.note,
    id: String(i),

    actor: "investigator",
    title: "Investigator",
    detail,
  }));
  assert.deepEqual(
    journal(updates).map((row) => row.event),
    updates.slice(3),
  );
});
const question = { ...sample.question, id: "q", title: "Did flights leave?" };
const read = {
  ...sample.note,

  actor: "reader",
  parent: "q",
  id: "r",
  title: "Check departures",
  status: "complete",
};
const source = {
  ...sample.source,
  id: "s",
  parent: "r",
  title: "Departure log",
};
const lead = {
  ...sample.lead,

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
  const events: Event[] = [question, read, other, source, lead];
  const entries = journal(events);
  assert.deepEqual(
    entries.map((row) => row.event.id),
    ["q", "r", "other"],
  );
  assert.deepEqual(entries[1].sources, [source]);
  assert.deepEqual(entries[1].leads, [lead]);
  assert.deepEqual(entries[2].sources, []);
});
test("keep earlier verdicts separate from current evidence, unanswered questions and viable leads", () => {
  const old = { ...sample.report, id: "old", status: "outdated" };
  const current = { ...sample.report, id: "current" };
  const answered = { ...question, id: "answered" };
  const finding = { ...sample.finding, parent: "answered", id: "finding" };
  const gap = { ...sample.gap, id: "gap", title: "Missing notice" };
  const events: Event[] = [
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
test("older whitespace turns stay out of log and graph without renumbering or inventing a verdict", () => {
  const root = { ...sample.claim, id: "claim", title: "Closed?" };
  const blank = {
    ...sample.note,
    id: "e1",
    actor: "investigator",

    title: "Investigator",
    parent: "claim",
    detail: "\n ",
  };
  const reply = { ...blank, id: "e2", detail: "## Answer\nNo evidence." };
  const events: Event[] = [root, blank, reply];
  assert.deepEqual(
    journal(events).map((r) => r.event.id),
    ["claim", "e2"],
  );
  const cards = mapEvents(events, new Set(["claim"]));
  assert.ok(!cards.e1);
  assert.ok(!cards.e2);
  const state = { id: "airport", title: "Closed?", status: "done", events };
  assert.match(reportText(state), /No evidence/);
  assert.doesNotMatch(
    reportText({ ...state, status: "running" }),
    /No evidence/,
  );
  assert.equal(outcome(state), "Provisional assessment");
});
test("a previous question does not hide a later provisional answer to a correction", () => {
  const question = {
    ...sample.message,
    actor: "user",
    intent: "question" as const,
  };
  const correction = {
    ...sample.correction,
    actor: "user",

    intent: "correction" as const,
  };
  const reply = {
    ...sample.note,
    actor: "investigator",

    title: "Investigator",
    detail: "Cargo continued.",
  };
  const state: import("./journal.ts").ReportState = {
    id: "airport",
    status: "done",
    title: "Closed?",
    events: [question, reply],
  };
  assert.doesNotMatch(reportText(state), /Cargo continued/);
  state.events.push(correction, reply);
  assert.match(reportText(state), /Cargo continued/);
});
test("report and timeline keep the explanation while removing only matching verdict labels", () => {
  const event = Object.freeze({
    ...sample.report,

    classification: "Refuted" as const,
    title: "Verdict: claim refuted – cargo flights continued",
    detail: "CLASSIFICATION: Refuted.\n\nA cargo flight departed.",
  });
  assert.equal(logText(event).text, "Cargo flights continued");
  const copy = reportText({
    id: "airport",
    status: "done",
    title: "Airport closed",
    events: [event],
  });
  assert.match(copy, /^Cargo flights continued\n\nRefuted: “Airport closed”/);
  assert.match(copy, /A cargo flight departed/);
  assert.doesNotMatch(copy, /proposed verdict/i);
  assert.equal(copy.match(/Refuted/gi)?.length, 1);
  const mismatch = { ...event, classification: "Supported" as const };
  assert.equal(logText(mismatch).text, event.title);
  assert.match(
    reportText({
      id: "airport",
      status: "done",
      title: "Airport",
      events: [mismatch],
    }),
    /CLASSIFICATION: Refuted/,
  );
});

test("report coverage counts repeated hits but only distinct result URLs opened", () => {
  const a = { url: "https://example.org/a" },
    b = { url: "https://example.org/b" };
  const state = {
    id: "airport",
    status: "done",
    title: "Airport",
    events: [
      { ...sample.search, results: [a, b] },
      { ...sample.search, results: [a] },
      { ...sample.source, ...a },
      { ...sample.source, ...a },
      { ...sample.source, url: "https://example.org/other" },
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
    id: "airport",
    title: "Airport",
    status: "done",
    events: [
      {
        ...sample.search,

        results: ["?day=1#page=4", "?day=1#page=5", "?day=2"].map((suffix) => ({
          url: "https://example.org/log.pdf" + suffix,
        })),
      },
      { ...sample.source, url: "https://example.org/log.pdf?day=1" },
    ],
  });
  assert.match(text, /Results 3 · Unique URLs 2 · Opened 1 of 2/);
});
test("the report leads with its conclusion and recorded classification and never guesses from a finding or free text", () => {
  const verdict = {
    ...sample.report,
    id: "v",

    classification: "Refuted" as const,
    title: "Cargo flights continued",
    detail: "The terminal closed.",
  };
  const state = {
    id: "airport",
    title: "Airport",
    status: "done",
    events: [verdict],
  };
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
    id: "airport",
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
    id: "airport",
    title: "Airport",
    status: "done",
    events: [
      {
        ...sample.report,

        title: "Old verdict",
        detail: "All flights stopped",
        status: "outdated",
        id: "prior",
      },
      {
        ...sample.observation,
        title: "Log",
        quote: "Departed",
        id: "p",
        url: "https://example.org/log",
      },
      {
        ...sample.finding,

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

test("execution failures retain their IDs but share one update and never appear as evidence", () => {
  const root = { ...sample.claim, id: "claim", title: "Closed?" };
  const bad = {
    ...sample.execution,

    actor: "reader",
    title: "Rejected record",
    detail: "Read the source",
    parent: "claim",
  };
  const events: Event[] = [
    root,
    { ...bad, id: "e1" },
    { ...bad, id: "e2" },
    { ...question, parent: "claim" },
  ];
  const grouped = journal(events);
  assert.equal(grouped.length, 3);
  assert.ok(grouped[1].errors);
  assert.equal(grouped[1].errors.length, 2);
  assert.deepEqual(
    grouped[1].errors.map((e) => e.id),
    ["e1", "e2"],
  );
  assert.deepEqual(Object.keys(mapEvents(events, new Set(["claim"]))), [
    "claim",
    "q",
  ]);
  assert.deepEqual(assessment(events).unresolved, [events.at(-1)]);
  assert.doesNotMatch(
    reportText({
      id: "airport",
      title: "Closed?",
      status: "incomplete",
      events,
    }),
    /Rejected record/,
  );
  assert.match(
    reportText({
      id: "airport",
      title: "Closed?",
      status: "incomplete",
      events,
    }),
    /Incomplete/i,
  );
});
test("claim prefixes move into metadata only in the log, including on questions", () => {
  const text = "Cargo flights continued.";
  for (const type of ["claim", "question"] as const) {
    const event = Object.freeze({
      ...sample[type],
      title: "Claim to check: " + text,
    });
    assert.deepEqual(logText(event), { role: "Claim to check", text });
    assert.equal(
      logText({ ...event, title: "Claim to check:" }).text,
      "Claim to check:",
    );
  }
  assert.deepEqual(logText(read), {
    role: "Note · Read source",
    text: read.title,
  });
  assert.deepEqual(logText(question), {
    role: "Question",
    text: question.title,
  });
  const message = {
    ...sample.message,

    actor: "user",
    intent: "question" as const,
    title: "Claim to check: what does that mean?",
  };
  assert.deepEqual(logText(message), {
    role: "You · Question",
    text: message.title,
  });
});

test("a saved follow-up report leaves the original assessment intact and shows scope separately", () => {
  const events: Event[] = [
    { ...sample.claim, id: "claim", title: "Traffic fell" },
    {
      ...sample.finding,
      id: "e1",

      parent: "claim",
      title: "Cargo fell",
      relation: "supports" as const,
    },
    {
      ...sample.finding,
      id: "e2",

      parent: "claim",
      title: "North Bay",
      relation: "context" as const,
    },
    {
      ...sample.report,
      id: "e3",

      parent: "claim",
      title: "Period unknown",
      classification: "Not Enough Evidence" as const,
      links: ["e2", "e1"],
    },
  ];
  const state = {
    id: "airport",
    status: "done",
    title: "Traffic fell",
    events,
  };
  const original = reportText(state);
  const ids = () => Object.keys(mapEvents(events, new Set(["claim", "e5"])));
  const before = ids();
  events.push(
    {
      ...sample.message,
      id: "e4",
      parent: "claim",

      actor: "user",
      title: "Where?",
      intent: "question" as const,
    },
    { ...sample.question, id: "e5", parent: "e4", title: "Where?" },
    {
      ...sample.finding,
      id: "e6",

      parent: "e5",
      title: "Follow-up finding",
      relation: "context" as const,
    },
    {
      ...sample.report,
      id: "e7",

      parent: "e5",
      title: "Answer",
      links: ["e6"],
      classification: "Supported" as const,
    },
  );
  events.splice(
    events.length - 1,
    0,
    {
      ...sample.note,
      id: "progress",

      actor: "investigator",
      parent: "claim",
      title: "Investigator",
      detail: "Checking location.",
    },
    {
      ...sample.note,
      id: "progress2",

      actor: "investigator",
      parent: "claim",
      title: "Investigator",
      detail: "Another location.",
    },
  );
  assert.equal(reportText(state), original);
  assert.equal(assessment(events).verdict?.id, "e3");
  assert.deepEqual(ids(), [...before, "e6"]);
  assert.match(
    original,
    /Context and scope\nNorth Bay[\s\S]*Findings and evidence\nCargo fell/,
  );
  assert.equal(journal(events).at(-1)?.event.id, "e7");
  events.push(
    {
      ...sample.instruction,
      id: "e8",

      actor: "user",
      title: "Reassess",
      parent: "claim",
    },
    { ...events[3], id: "e9" },
  );
  assert.equal(assessment(events).verdict?.id, "e9");
});

test("report coverage distinguishes opened fact checks, saved documents and active evidence without searches", () => {
  const state = {
    id: "airport",
    title: "Airport",
    status: "done",
    events: [
      {
        ...sample.source,

        title: "Fact-checking North Bay",
        url: "https://example.org/story",
        mime: "text/html",
      },
      {
        ...sample.source,

        title: "Log",
        mime: "application/pdf",
        origin: "upload",
      },
      { ...sample.source, title: "Notice", fromCase: "other" },
      { ...sample.passage },
      { ...sample.finding, relation: "context" as const },
      { ...sample.finding, relation: "supports" as const },
      { ...sample.finding, status: "outdated" },
      { ...sample.gap },
      {
        ...sample.report,

        title: "Advisory report: cargo flights continued",
        classification: "Refuted" as const,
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
  const events: Event[] = [
    { ...sample.claim, id: "claim", title: "Airport" },
    { ...sample.gap, id: "e1", title: "Date unknown", parent: "claim" },
    {
      ...sample.report,
      id: "e2",

      parent: "claim",
      title: "Date unknown",
      links: ["e1"],
    },
    {
      ...sample.message,
      id: "e3",

      parent: "claim",
      actor: "user",
      intent: "question" as const,
      title: "Why?",
    },
    {
      ...sample.report,
      id: "e4",

      parent: "claim",
      title: "Explanation",
      links: ["e1"],
    },
  ];
  assert.equal(assessment(events).verdict?.id, "e2");
  assert.ok(assessment(events).conversation.has("e4"));
});

test("currency headlines and inline verdicts avoid boilerplate and title matches include publisher signatures", () => {
  const text = reportText({
    id: "airport",
    title: "New airport fee",
    status: "done",
    events: [
      { ...sample.source, title: "Airport fees unchanged – Full Fact" },
      {
        ...sample.report,

        title: "Advisory report: £5 fee ruled out",
        classification: "Refuted" as const,
        detail: "Verdict: Refuted. The schedule has no fee.",
      },
    ],
  });
  assert.equal(
    logText({
      ...sample.report,

      title: "Advisory report: £5 fee ruled out",
      classification: "Refuted" as const,
    }).text,
    "£5 fee ruled out",
  );
  assert.equal(
    logText({
      ...sample.report,

      title: "Advisory report (updated): origin of the airport claim",
      classification: "Refuted" as const,
    }).text,
    "Origin of the airport claim",
  );
  assert.match(text, /^£5 fee ruled out/);
  assert.equal(text.match(/Refuted/g)?.length, 1);
  assert.match(text, /The schedule has no fee/);
  assert.match(text, /Fact-checks \(title match\) 1/);
});

test("a revised verdict replaces the previous card and log entry but replay retains both versions", () => {
  const claim = { ...sample.claim, id: "claim", title: "Closed" };
  const original = {
    ...sample.report,
    id: "e1",

    title: "Closed",
    parent: "claim",
    classification: "Supported" as const,
  };
  const revised = {
    ...original,
    id: "e2",
    title: "Open",
    classification: "Refuted" as const,
  };
  const events: Event[] = [claim, original, revised];
  assert.deepEqual(Object.keys(mapEvents(events, new Set(["claim"]))), [
    "claim",
    "e2",
  ]);
  assert.deepEqual(
    journal(events).map((r) => r.event.id),
    ["claim", "e2"],
  );
  assert.deepEqual(assessment(events).previous, [original]);
  assert.deepEqual(Object.keys(mapEvents(events.slice(0, -1), new Set())), [
    "claim",
    "e1",
  ]);
});

test("an active resolution closes a gap and revising it reopens the gap", () => {
  const gap = { ...sample.gap, id: "g", title: "What time?" };
  const answer = { ...sample.finding, id: "a", title: "Noon", resolves: ["g"] };
  assert.deepEqual(assessment([gap, answer]).unresolved, []);
  assert.deepEqual(
    assessment([gap, { ...answer, status: "outdated" }]).unresolved,
    [gap],
  );
});

test("copying a finding includes the original quotation and URL once across shared assertions", () => {
  const text = reportText({
    id: "airport",
    title: "Airport",
    status: "done",
    events: [
      { ...sample.claim, id: "claim", title: "Airport" },
      {
        ...sample.source,

        id: "s",
        title: "Flight log",
        url: "https://example.org/log",
      },
      {
        ...sample.observation,

        id: "o",
        parent: "s",
        title: "Flight",
        quote: "Cargo departed at noon.",
      },
      ...["a", "b"].map((id) => ({
        ...sample.assertion,

        id,
        title: "Flights continued",
        links: ["o"],
      })),
      {
        ...sample.finding,

        id: "f",
        title: "Open",
        relation: "supports" as const,
        links: ["a", "b"],
      },
      {
        ...sample.report,

        id: "r",
        title: "Open",
        classification: "Supported" as const,
        links: ["f"],
      },
    ],
  });
  assert.equal(text.split("Cargo departed at noon.").length, 2);
  assert.ok(text.includes("https://example.org/log"));
});

test("copied checks identify which comparison the finding assessed", () => {
  const text = reportText({
    id: "airport",
    title: "Revenue and expenses",
    status: "incomplete",
    events: [
      { ...sample.claim, id: "claim", title: "Revenue and expenses" },
      {
        ...sample.question,

        id: "q",
        title: "What changed?",
        scopes: [
          {
            title: "Income rose",
            frame: "comparison",
            roles: {},
            missing: ["unit"],
          },
          {
            title: "Costs fell",
            frame: "comparison",
            roles: {},
            missing: ["unit"],
          },
        ],
      },
      {
        ...sample.finding,

        id: "f",
        title: "Measure",
        links: [],
        checks: [
          {
            target: "q",
            scope: 1,
            role: "unit",
            status: "contextualized" as const,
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

test("submitted claims use the claim label without a speaker", () => {
  assert.equal(
    logText({ ...sample.claim, actor: "user", title: "North Bay" }).role,
    "Claim",
  );
});
