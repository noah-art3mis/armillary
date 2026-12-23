import { test } from "node:test";
import assert from "node:assert/strict";
import { reference } from "./reference.js";
test("only completed, matching cases with an accepted report can reveal the reference", () => {
  const rows = [
    {
      claim: "North Bay closed",
      label: "Refuted",
      justification: "There was a cargo flight.",
      questions: [
        {
          question: "Did any aircraft leave?",
          answers: [{ answer: "Yes", source_url: "https://example.test" }],
        },
      ],
    },
  ];
  const state = {
    sampleId: "averitec-0",
    title: "North Bay closed",
    status: "done",
    events: [{ type: "report", classification: "Supported" }],
  };
  assert.equal(reference(rows, state).label, "Refuted");
  assert.equal(reference(rows, state).actual, "Supported");
  for (const override of [
    { title: "edited" },
    { status: "running" },
    { events: [] },
    { sampleId: undefined },
  ])
    assert.equal(reference(rows, { ...state, ...override }), undefined);
});
