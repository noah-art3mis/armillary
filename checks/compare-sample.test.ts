import type { Investigation } from "../web/workspace.ts";
import type { Classification } from "../domain/events.ts";
import { snapshot } from "../projections/snapshot.ts";
import { caseState } from "./fixtures/cases.ts";

function completed(
  sampleId: string,
  title: string,
  classification: Classification,
): Investigation {
  const at = "2026-01-01T00:00:00.000Z";
  return {
    ...snapshot(
      caseState({
        sampleId,
        title,
        events: [
          {
            id: "report",
            type: "report",
            title: "Assessment",
            parent: "claim",
            links: [],
            classification,
            at,
          },
        ],
      }),
    ),
    status: "done",
  };
}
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
  const state = completed("averitec-0", "North Bay closed", "Supported");
  const lookup: Parameters<typeof compareSample>[1] = async (dataset, id) =>
    dataset === "averitec" && id === "0" ? rows[0] : undefined;
  assert.equal((await compareSample(state, lookup))?.label, "Refuted");
  assert.equal((await compareSample(state, lookup))?.actual, "Supported");
  const overrides: Partial<Investigation>[] = [
    { title: "edited" },
    { status: "running" },
    { events: [] },
    { sampleId: undefined },
  ];
  for (const override of overrides)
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
    const state = completed(sampleId, "Bay closed", "Refuted");
    const lookup: Parameters<typeof compareSample>[1] = async (name, id) =>
      sampleId === name + "-" + id
        ? { claim: state.title, label: "Publisher label" }
        : undefined;
    assert.equal(
      (await compareSample(state, lookup))?.label,
      "Publisher label",
    );
    assert.equal(
      await compareSample({ ...state, title: "changed" }, lookup),
      undefined,
    );
  }
});
