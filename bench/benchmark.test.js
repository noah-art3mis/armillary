import test from "node:test";
import assert from "node:assert/strict";
import { prepare, compare } from "./grade.js";
import { searchIndex } from "./search.js";
const row = {
  claim: "Airport closed",
  label: "Refuted",
  claim_date: "4-5-2020",
  location_ISO_code: "BR",
  questions: [
    {
      question: "Flights?",
      answers: [
        {
          answer: "Yes",
          source_url:
            "https://web.archive.org/web/20210909120000/https://example.org/log",
        },
      ],
    },
  ],
  justification: "private",
};
const doc = {
  id: "log",
  country: "BR",
  published: "2020-05-02",
  captured: "2020-05-03",
  url: "https://example.org/log",
  text: "Airport open",
};
test("blind task and frozen geography exclude later edits, ambiguous dates and other countries", () => {
  const { task } = prepare("averitec", row, 0);
  assert.deepEqual(task, {
    id: "averitec-0",
    claim: row.claim,
    before: "2020-05-04",
    country: "BR",
  });
  const search = searchIndex(task, [
    doc,
    ...[
      { published: null },
      { country: "US" },
      { country: null },
      { captured: task.before },
      { captured: "2021-01-01" },
      { published: "2019-02-29" },
      { captured: null },
      {
        url: "https://web.archive.org./web/20210505120000/https://example.org",
      },
      { url: "https://web.archive.org/web/20210505120000/https://example.org" },
    ].map((patch, i) => ({ ...doc, id: String(i), ...patch })),
  ]);
  assert.deepEqual(search("airport"), [doc]);
  assert.throws(() => searchIndex({ ...task, country: null }, [doc]));
  assert.throws(() => searchIndex({ ...task, before: null }, [doc]));
});
test("match answers to their own sources, distinct from label accuracy", () => {
  const gold = prepare("averitec", row, 0);
  const result = compare(gold, {
    ...gold.task,
    label: "Supported",
    evidence: [{ url: doc.url, answer: "Yes", question: "Flights?" }],
  });
  assert.equal(result.correct, false);
  assert.equal(result.matches[0].answer, true);
  assert.equal(result.matches[0].url, true);
  assert.equal(result.matches[0].question, true);
});
test("FEVER requires a complete alternative sentence group", () => {
  const gold = prepare(
    "fever",
    {
      id: 23,
      claim: "airport",
      label: "SUPPORTS",
      evidence: [
        [
          [1, 2, "A", 3],
          [1, 3, "B", 4],
        ],
        [[2, 4, "C", 0]],
      ],
    },
    0,
  );
  const score = (evidence) =>
    compare(gold, { id: "fever-23", label: "SUPPORTS", evidence }).complete;
  assert.equal(score([["A", 3]]), false);
  assert.equal(score([["C", 0]]), true);
});

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
test("isolated benchmark MCP cannot widen scope or cite unseen material", async (t) => {
  const root = mkdtempSync(tmpdir() + "/scope-");
  const task = prepare("averitec", row, 0).task;
  writeFileSync(root + "/case", JSON.stringify({ ...task, label: "Refuted" }));
  writeFileSync(
    root + "/docs",
    JSON.stringify([
      { ...doc, secret: "private" },
      { ...doc, id: "late", captured: "2022-05-03" },
    ]),
  );
  const c = new Client({ name: "bench", version: "1" });
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        "bench/server.js",
        root + "/case",
        root + "/docs",
        root + "/prediction",
      ],
    }),
  );
  t.after(() => c.close());
  const run = async (name, args = {}, error = false) => {
    const r = await c.callTool({ name, arguments: args });
    assert.equal(!!r.isError, error, r.content[0].text);
    if (!error) return JSON.parse(r.content[0].text);
  };
  assert.deepEqual(await run("get_case"), task);
  const prediction = {
    label: "Refuted",
    evidence: [
      { id: "log", question: "Open?", answer: "Yes", quote: "Airport open" },
    ],
  };
  await run("submit", prediction, true);
  assert.deepEqual(
    await run("search", {
      query: "airport",
      before: "2023-01-01",
      country: "US",
    }),
    [doc],
  );
  await run(
    "submit",
    {
      ...prediction,
      evidence: [{ ...prediction.evidence[0], quote: "invented" }],
    },
    true,
  );
  await run("submit", prediction);
  const [saved] = JSON.parse(readFileSync(root + "/prediction", "utf8"));
  assert.equal(saved.evidence[0].url, doc.url);
  assert.deepEqual(saved.searches, [{ query: "airport", ids: ["log"] }]);
});

test("reject ambiguous document IDs and predictions made under a changed scope", () => {
  const gold = prepare("averitec", row, 0);
  assert.throws(() =>
    searchIndex(gold.task, [doc, { ...doc, text: "Different" }]),
  );
  assert.throws(() =>
    compare(gold, {
      ...gold.task,
      before: "2025-01-01",
      label: "Refuted",
      evidence: [],
    }),
  );
  assert.throws(() =>
    compare(gold, {
      ...gold.task,
      country: "GB",
      label: "Refuted",
      evidence: [],
    }),
  );
});
test("unscoped data only counts as external diagnostics", () => {
  const gold = prepare("averitec", row, 0);
  const baseline = {
    claim_id: 0,
    claim: row.claim,
    pred_label: "Refuted",
    evidence: [],
  };
  assert.throws(() =>
    compare(gold, { id: gold.task.id, label: "Refuted", evidence: [] }),
  );
  assert.throws(() => compare(gold, { ...baseline, country: "GB" }));
  assert.equal(compare(gold, baseline).mode, "external");
});
