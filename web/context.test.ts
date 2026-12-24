import { sample, session } from "./test-data.ts";
import { tableExcerpt } from "./report-markdown.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { excerpt } from "./excerpt.ts";
import { costRows, costSummary } from "./costs.ts";
test("quotes retain both ends, preserve Unicode and borrow unused space from the other side", () => {
  const quote = "Cargo left";
  for (const [before, after] of [
    ["", "a".repeat(700)],
    ["✈".repeat(700), ""],
    ["🛫".repeat(700), "b".repeat(700)],
  ]) {
    const result = excerpt(before + quote + after, quote);
    assert.ok(result);
    assert.equal([...(result.before + quote + result.after)].length, 480);
    assert.equal(result.before.startsWith("…"), !!before);
    assert.equal(result.after.endsWith("…"), !!after);
    assert.ok((result.before + result.after).isWellFormed());
    if (before && after)
      assert.ok(Math.abs([...result.before].length - result.after.length) <= 1);
  }
  assert.deepEqual(excerpt("ABC", "B"), { before: "A", after: "C" });
  assert.equal(excerpt("ABC", "D"), null);
  const long = "x".repeat(550);
  assert.deepEqual(excerpt("before" + long + "after", long), {
    before: "",
    after: "",
  });
});
test("cost rows count search and reading charges once and retain other expenses", () => {
  const events = [
    { ...sample.search, cost: 0.007 },
    { ...sample.search, cost: 0.007 },
    { ...sample.note, actor: "reader", cost: 0 },
    { ...sample.source, cost: 0.004 },
    { ...sample.source, mime: "image/jpeg", cost: 0.01 },
    { ...sample.gap, cost: 0.001 },
  ];
  const data = { ...session, cost: 0.049, modelCost: 0.02, events };
  assert.deepEqual(costRows(data), [
    ["Model cost", 0.02],
    ["Searches (2)", 0.014],
    ["Source reads", 0.004],
    ["Images", 0.01],
    ["Other", 0.001],
  ]);
  assert.equal(
    costRows({ ...data, modelCost: undefined })[0][1].toFixed(4),
    "0.0200",
  );
});

test("24-hour local times round trip independently of browser locale and keep UTC cutoffs explicit", async () => {
  const { parseTime, displayTime } = await import("./time.ts");
  assert.equal(parseTime("08/12/2025 21:00"), "2025-12-08T21:00");
  assert.equal(parseTime("29 02 2024 00:00"), "2024-02-29T00:00");
  assert.equal(displayTime("2025-12-08"), "08/12/2025");
  assert.equal(
    displayTime("2025-12-08T21:00:15-03:00"),
    "08/12/2025 21:00 -03:00",
  );
  assert.equal(displayTime("2025-12-08T21:00"), "08/12/2025 21:00");
  assert.equal(displayTime("2025-12-09T00:00:00.000Z"), "09/12/2025 00:00 UTC");
  for (const value of [
    "29/02/2025 12:00",
    "31/04/2025 10:23",
    "01/12/2025 24:00",
    "10/10/2025 11:60",
    "12/09/2025 3:45 PM",
  ])
    assert.equal(parseTime(value), null);
});

test("report settings retain separate hosted model and search funding", () => {
  const summary = costSummary(
    {
      ...session,
      provider: "openrouter",
      modelId: "archived/model",
      events: [],
      funding: { openrouter: "guest", exa: "personal" },
      uncertain: true,
    },
    null,
    String,
    (key) => key,
    "en",
  );
  assert.deepEqual(summary.config, [
    ["Model", "archived/model"],
    ["OpenRouter", "Guest"],
    ["Exa", "My credits"],
    ["Provider", "OpenRouter"],
  ]);
  assert.deepEqual(summary.rates, []);
  assert.deepEqual(summary.notes, ["Charge unconfirmed"]);
});
test("ChatGPT archives preserve a recorded model without inferring reference rates", () => {
  const { config, rates } = costSummary(
    { ...session, provider: "chatgpt", modelId: "saved-model", events: [] },
    null,
    String,
    (key) => key,
    "en",
  );
  assert.deepEqual(config, [
    ["Model", "saved-model"],
    ["Provider", "ChatGPT"],
  ]);
  assert.deepEqual(rates, []);
});

test("table excerpts keep the original headings across rows of dashes", () => {
  const quote = "NB24 | Noon";
  const text =
    "| Flight | Time |\n| --- | --- |\n| NB07 | Dawn |\n| - | - |\n| " +
    quote +
    " |";
  const result = tableExcerpt(text, quote, excerpt(text, quote)!);
  assert.ok(result);
  assert.deepEqual(
    result.header.map((c) => c.text),
    ["Flight", "Time"],
  );
  assert.equal(result.selected, 2);
});
test("table excerpts keep escaped pipes and fall back for excess cells", () => {
  const header = "| Flight | Time |\n| --- | --- |\n";
  for (const quote of ["NB24 | Noon | CANCELLED", "NB24 \\| NB25 | Noon"]) {
    const text = header + "| " + quote + " |";
    const result = tableExcerpt(text, quote, excerpt(text, quote)!);
    if (quote.includes("CANCELLED")) assert.equal(result, null);
    else assert.equal(result?.rows[0][0].text, "NB24 | NB25");
  }
});
