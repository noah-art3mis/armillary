import { test } from "vitest";
import assert from "node:assert/strict";
import { compareSample } from "../web/compare-sample.ts";
test("only completed, matching cases with an accepted report can reveal the reference", async () => {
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
  const lookup = async (dataset, id) => rows[id];
  assert.equal((await compareSample(state, lookup)).label, "Refuted");
  assert.equal((await compareSample(state, lookup)).actual, "Supported");
  for (const override of [
    { title: "edited" },
    { status: "running" },
    { events: [] },
    { sampleId: undefined },
  ])
    assert.equal(
      await compareSample({ ...state, ...override }, lookup),
      undefined,
    );
});
test("the hosted report uses the selected publisher label and requires the matching claim", async () => {
  for (const sampleId of [
    "factck-2",
    "druid-22",
    "multifc-dev-check-032",
    "averitec-0",
  ]) {
    const state = {
      sampleId,
      title: "Bay closed",
      status: "done",
      events: [{ type: "report", classification: "Refuted" }],
    };
    const lookup = async (name, id) =>
      sampleId === name + "-" + id
        ? { claim: state.title, label: "Publisher label" }
        : undefined;
    assert.equal((await compareSample(state, lookup)).label, "Publisher label");
    assert.equal(
      await compareSample({ ...state, title: "changed" }, lookup),
      undefined,
    );
  }
});
