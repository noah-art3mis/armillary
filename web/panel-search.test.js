import { mapEvents } from "./events.js";
import { translate } from "./language.js";
import { logText } from "./journal.ts";

import { test } from "vitest";
import assert from "node:assert/strict";
import { fold, search } from "./panel-search.ts";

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

test("finding and note qualifiers remain searchable inside their respective groups", () => {
  const events = [
    { id: "root", type: "claim", title: "Closed?" },
    {
      id: "f",
      type: "finding",
      relation: "context",
      title: "Hours",
      parent: "root",
    },
    {
      id: "g",
      type: "finding",
      relation: "supports",
      title: "Schedules",
      parent: "root",
    },
    {
      id: "n",
      type: "note",
      actor: "investigator",
      title: "Reading",
      links: ["f"],
      parent: "root",
    },
    { id: "r", type: "note", actor: "reader", title: "Fetch", parent: "root" },
    {
      id: "u",
      type: "note",
      actor: "investigator",
      title: "Investigator",
      detail: "Checking",
      parent: "root",
    },
  ];
  for (const [lang, finding, note, context, analysis, update] of [
    ["en", "Finding", "Note", "Context", "Analysis", "Update"],
    ["pt-BR", "Constatação", "Nota", "Contexto", "Análise", "Atualização"],
    ["es", "Hallazgo", "Nota", "Contexto", "Análisis", "Actualización"],
  ]) {
    const t = translate(lang);
    const cards = mapEvents(events, new Set(["root"]), null, t);
    const sections = search(events, cards, t, "type", "").sections;
    assert.deepEqual(
      sections.slice(1).map((s) => [s.name, s.items.map((i) => i.id)]),
      [
        [finding, ["f", "g"]],
        [note, ["n", "r"]],
      ],
    );
    for (const [event, kind, qualifier] of [
      [events[1], finding, context],
      [events[3], note, analysis],
      [events[5], note, update],
    ]) {
      const heading = kind + " · " + qualifier;
      assert.equal(logText(event, t).role, heading);
      assert.equal(
        search(events, cards, t, "log", fold(qualifier)).matches[0]?.kind,
        heading,
      );
    }
  }
});

test("lead status stays searchable in Nodes and the log", () => {
  const events = [{ id: "lead", type: "lead", title: "Read the roster" }];
  const cards = { lead: { groupName: "Leads", indexStatus: "Pursued" } };
  for (const order of ["type", "log"]) {
    const { matches } = search(events, cards, (s) => s, order, "pursued");
    assert.deepEqual(
      matches.map((match) => match.id),
      ["lead"],
    );
  }
});
