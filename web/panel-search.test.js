import { test } from "vitest";
import assert from "node:assert/strict";
import { search } from "./panel-search.ts";

test("node search preserves journal numbers and puts keyboard matches in group order", () => {
  const events = [
    { id: "query", type: "search", title: "São Paulo" },
    {
      id: "source",
      type: "source",
      title: "Timetable",
      url: "https://airport.example/sao",
    },
    { id: "claim", type: "claim", title: "São Paulo airport closed" },
    {
      id: "quote",
      type: "observation",
      title: "Status",
      quote: "Airport open",
    },
  ];
  const cards = {
    source: { groupName: "Source" },
    claim: { groupName: "Claim" },
  };
  const result = search(events, cards, (s) => s, "type", "sao");
  assert.equal(result.total, 3);
  assert.deepEqual(
    result.matches.map((match) => match.code),
    ["#03", "#02"],
  );
  assert.deepEqual(
    result.sections.map(({ name }) => name),
    ["Claim", "Source"],
  );
});

test("log search only returns updates with a journal entry", () => {
  const events = [
    " ",
    "I will record the findings.",
    "Checking the bulletin.",
  ].map((detail, i) => ({
    id: String(i),
    type: "note",
    actor: "investigator",
    title: "Investigator",
    detail,
  }));
  const result = search(events, {}, (s) => s, "log", "update");
  assert.deepEqual(
    result.matches.map((m) => m.title),
    ["Checking the bulletin."],
  );
});
