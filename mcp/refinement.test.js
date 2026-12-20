import test from "node:test";
import assert from "node:assert/strict";
import { validate } from "./validate.js";

function fixture() {
  const source = "Airport closed";
  const events = [];
  function add(action, id, fields) {
    const result = validate({ source, events }, { action, id, ...fields });
    if (result) events.push(result);
  }
  add("record_claim", "airport", { quote: source });
  add("open_thread", "ops", {
    parent: "airport",
    question: "Which flights stopped?",
  });
  function step(event, id = event) {
    add("advance", id, {
      event,
      thread: "ops",
      trigger: "claim",
      reason: "Check the bulletin",
      decision: event === "submitted" ? "open" : "continue",
      previous: event === "submitted" ? null : "Checked the bulletin",
      ...(event === "submitted" && {
        scope: {
          restatement: source,
          claims: [source],
          time: null,
          place: null,
        },
      }),
    });
  }
  step("submitted");
  add("record_passage", "log", {
    parent: "ops",
    quote: "Passenger service suspended.",
    url: "https://example.org/log",
    locator: "Opening",
    retrievedAt: null,
    version: null,
  });
  const refine = (id) =>
    add("refine_claim", id, {
      parent: "airport",
      passage: "log",
      proposition: id + " flights stopped",
      reason: "Check services separately",
    });
  return { add, step, refine };
}

test("changing findings requires a fresh challenge and audit on the active thread", () => {
  const { step, refine, add } = fixture();
  step("alternative");
  step("draft");
  refine("passenger");
  assert.throws(() => step("ready"), /challenge/i);
  step("alternative", "retry");
  step("draft", "audit");
  step("ready");
  add("set_finding", "discard", {
    state: "dead_end",
    target: "passenger",
    reason: "Wrong service",
  });
  assert.throws(() => step("finish"), /challenge/i);
  assert.throws(
    () =>
      add("write_report", "stale", {
        claim: "airport",
        outcome: "unresolved",
        assessments: [],
        text: "Unresolved",
      }),
    /challenge/i,
  );
  step("alternative", "again");
  const report = () =>
    add("write_report", "updated", {
      claim: "airport",
      outcome: "unresolved",
      assessments: [],
      text: "Unresolved",
    });
  assert.throws(report, /audit/i);
  step("draft", "final-audit");
  step("ready", "final-ready");
  report();
  step("finish");
});

for (const relation of ["contradicts", "insufficient", "supports"]) {
  test(
    "full support requires evidence for each service when cargo evidence " +
      relation,
    () => {
      const { add, refine } = fixture();
      for (const claim of ["passenger", "cargo"]) {
        refine(claim);
        add("assess", claim + "-finding", {
          claim,
          relation: claim === "cargo" ? relation : "supports",
          premises: ["log"],
          reason: "Check the log.",
        });
      }
      const report = () =>
        add("write_report", "result", {
          claim: "airport",
          outcome: "supported",
          assessments: ["passenger-finding", "cargo-finding"],
          text: "All flights stopped.",
        });
      if (relation === "supports") report();
      else assert.throws(report, /cargo/);
    },
  );
}
