import { sample } from "./test-data.ts";
import { mapEvents } from "./events.ts";
import { translate } from "./language.ts";
import { logText } from "./journal.ts";

import { test } from "vitest";
import assert from "node:assert/strict";
import { fold, search } from "./panel-search.ts";

test("node search preserves journal numbers and puts keyboard matches in group order", () => {
  const events = [
    { ...sample.search, id: "query", title: "São Paulo" },
    {
      ...sample.source,
      id: "source",

      title: "Timetable",
      url: "https://airport.example/sao",
    },
    { ...sample.claim, id: "claim", title: "São Paulo airport closed" },
    {
      ...sample.observation,
      id: "quote",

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
    ...sample.note,
    id: String(i),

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
    { ...sample.claim, id: "root", title: "Closed?" },
    {
      ...sample.finding,
      id: "f",

      relation: "context" as const,
      title: "Hours",
      parent: "root",
    },
    {
      ...sample.finding,
      id: "g",

      relation: "supports" as const,
      title: "Schedules",
      parent: "root",
    },
    {
      ...sample.note,
      id: "n",

      actor: "investigator",
      title: "Reading",
      links: ["f"],

      parent: "root",
    },
    {
      ...sample.note,
      id: "r",
      actor: "reader",
      title: "Fetch",
      parent: "root",
    },
    {
      ...sample.note,
      id: "u",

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
    const cards = mapEvents(events, new Set(["root"]), undefined, t);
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
    ] as const) {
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
  const events = [{ ...sample.lead, id: "lead", title: "Read the roster" }];
  const cards = { lead: { groupName: "Leads", indexStatus: "Pursued" } };
  for (const order of ["type", "log"] as const) {
    const { matches } = search(events, cards, (s) => s, order, "pursued");
    assert.deepEqual(
      matches.map((match) => match.id),
      ["lead"],
    );
  }
});

test("node sections follow evidence tiers from verdict to original sources", () => {
  const events = [
    sample.claim,
    sample.source,
    sample.observation,
    sample.assertion,
    sample.finding,
    sample.report,
  ];
  const cards = Object.fromEntries(
    events.map((e) => [e.id, { groupName: e.type }]),
  );
  const result = search(events, cards, (s) => s, "type", "");
  assert.deepEqual(
    result.sections.map((s) => s.type),
    ["report", "claim", "finding", "assertion", "observation", "source"],
  );
});
