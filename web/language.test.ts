import { sample, session } from "./test-data.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { languageFor, translate } from "./language.ts";
import { reportText } from "./report-text.ts";
test("shared words and place names do not override the language of the claim", () => {
  for (const [title, expected] of [
    ["Hubo dos vuelos de carga en el aeropuerto el domingo.", "es"],
    ["The airport in São Paulo was closed on Sunday.", "en"],
    ["O aeroporto é aberto?", "pt-BR"],
  ])
    assert.equal(
      languageFor({ ...session, title, events: [] }, "auto", "en"),
      expected,
    );
});
test("automatic language follows a case, not the publisher, and explicit settings take priority", () => {
  const state = {
    ...session,
    title: "O aeroporto fechou para todos os voos?",
    events: [
      { ...sample.source, title: "Airport departure log" },
      {
        ...sample.report,

        title: "O aeroporto continuou aberto para voos de carga.",
        detail:
          "O registro mostra que um avião de carga decolou do aeroporto na manhã de domingo.",
        classification: "Refuted" as const,
      },
    ],
  };
  assert.equal(languageFor(state, "auto", "en"), "pt-BR");
  assert.equal(
    languageFor(
      {
        ...session,
        title: "¿Se cerró el aeropuerto para todos los vuelos?",
        events: [],
      },
      "auto",
      "pt-BR",
    ),
    "es",
  );
  assert.equal(languageFor(state, "en", "pt-BR"), "en");
  assert.equal(languageFor(null, "auto", "es-MX"), "es");
  assert.equal(languageFor(null, "auto", "fr"), "en");
  assert.equal(
    languageFor(
      { ...session, title: "All flights were cancelled.", events: [] },
      "auto",
      "pt-BR",
    ),
    "en",
  );
  for (const [locale, verdict] of [
    ["pt-BR", "Refutada"],
    ["es", "Refutada"],
    ["en", "Refuted"],
  ]) {
    const text = reportText({ ...state, status: "done" }, translate(locale));
    assert.ok(text.includes(verdict));
    assert.ok(text.includes(state.title));
  }
});
