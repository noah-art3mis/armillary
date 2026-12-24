import { z } from "zod";
import { toolText } from "./mcp-result.ts";
import { prediction as predictionSchema } from "./submission.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { prepare, compare } from "./grade.ts";
import { searchIndex } from "./search.ts";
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
    mode: "open",
    label: "Supported",
    searches: [{ query: "airport", ids: ["log"] }],
    evidence: [
      {
        id: "log",
        quote: doc.text,
        published: doc.published,
        captured: doc.captured,
        url: doc.url,
        answer: "Yes",
        question: "Flights?",
      },
    ],
  });
  assert.equal(result.correct, false);
  assert.ok("matches" in result && result.matches);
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
  const score = (evidence: [string, number][]) => {
    const result = compare(gold, {
      id: "fever-23",
      label: "SUPPORTS",
      evidence,
    });
    assert.ok("complete" in result);
    return result.complete;
  };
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
        "bench/server.ts",
        "open",
        root + "/case",
        root + "/prediction",
        root + "/docs",
      ],
    }),
  );
  t.onTestFinished(() => c.close());
  const run = async (
    name: string,
    args: Record<string, unknown> = {},
    error = false,
  ): Promise<unknown> => {
    const r = await c.callTool({ name, arguments: args });
    assert.equal(!!r.isError, error, toolText(r));
    if (!error) return JSON.parse(toolText(r));
  };
  await run("submit", { label: "Not Enough Evidence", evidence: [] }, true);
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
  const [saved] = z
    .array(predictionSchema)
    .parse(JSON.parse(readFileSync(root + "/prediction", "utf8")));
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
      mode: "open",
      before: "2025-01-01",
      label: "Refuted",
      evidence: [],
    }),
  );
  assert.throws(() =>
    compare(gold, {
      ...gold.task,
      mode: "open",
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

import { DatabaseSync } from "node:sqlite";
import { execFileSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:http";
test("same driver checks matched cases with and without a scoped SQLite collection", async (t) => {
  const root = mkdtempSync(tmpdir() + "/paired-");
  const gold = prepare("averitec", row, 0);
  const db = new DatabaseSync(root + "/corpus.sqlite");
  db.exec(
    "create table documents(id, country, published, captured, url, text)",
  );
  for (const d of [
    doc,
    { ...doc, id: "late", captured: "2020-05-05" },
    { ...doc, id: "other", country: "US" },
  ])
    db.prepare("insert into documents values(?,?,?,?,?,?)").run(
      ...Object.values(d),
    );
  db.close();
  writeFileSync(
    root + "/tasks",
    [gold.task, { ...gold.task, id: "averitec-1", country: null }]
      .map((t) => JSON.stringify(t))
      .join("\n"),
  );
  const modelMessage = z.object({
    role: z.string(),
    content: z.string(),
    tool_name: z.string().optional(),
  });
  const prompts: z.infer<typeof modelMessage>[][] = [];
  const model = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const { tools, messages } = z
      .object({
        tools: z.array(z.object({ function: z.object({ name: z.string() }) })),
        messages: z.array(modelMessage),
      })
      .parse(JSON.parse(raw));
    const open = tools.some((tool) => tool.function.name === "search");
    const last = messages.at(-1);
    assert.ok(last);
    let name = "submit",
      args: Record<string, unknown> = { label: "Supported", evidence: [] };
    if (last.role === "user") {
      prompts.push(messages);
      name = "get_case";
      args = {};
    } else if (last.tool_name === "get_case" && open) {
      name = "search";
      args = { query: "airport" };
    } else if (last.tool_name === "search") {
      const hits = z
        .array(z.object({ id: z.string() }))
        .parse(JSON.parse(last.content));
      assert.deepEqual(
        hits.map((d) => d.id),
        ["log"],
      );
      args = {
        label: "Refuted",
        evidence: [
          {
            id: "log",
            question: "Flights?",
            answer: "Yes",
            quote: "Airport open",
          },
        ],
      };
    }
    res.end(
      JSON.stringify({
        prompt_eval_count: last.role === "user" ? 50 : undefined,
        message: {
          role: "assistant",
          content: "",
          tool_calls: [{ function: { name, arguments: args } }],
        },
      }),
    );
  });
  await new Promise<void>((ok) => model.listen(0, "127.0.0.1", ok));
  t.onTestFinished(() => {
    model.close();
  });
  const address = model.address();
  assert.ok(address && typeof address !== "string");
  await promisify(execFile)(
    process.execPath,
    [
      "bench/pair.ts",
      root + "/tasks",
      root + "/corpus.sqlite",
      root + "/run",
      "bench/ollama.ts",
    ],
    {
      env: {
        ...process.env,
        ARMILLARY_MODEL: "fixture",
        ARMILLARY_PORT: String(address.port),
      },
    },
  );
  assert.equal(prompts.length, 2);
  assert.deepEqual(prompts[0], prompts[1]);
  assert.doesNotMatch(
    prompts[0][0].content,
    /With search|Without search|frozen corpus/,
  );
  const lastPrompt = prompts[0].at(-1);
  assert.ok(lastPrompt);
  assert.match(lastPrompt.content, /Airport closed/);
  const read = (n: string): unknown =>
    JSON.parse(readFileSync(root + "/run/" + n + ".json", "utf8"));
  assert.deepEqual(read("skipped"), ["averitec-1"]);
  const predictions = z
    .array(
      predictionSchema
        .extend({
          mode: z.string(),
          metrics: z.object({
            elapsedMs: z.number(),
            tokens: z.object({ input: z.number().nullable() }),
            toolCalls: z.number(),
          }),
        })
        .loose(),
    )
    .parse(read("predictions"));
  assert.equal(predictions.length, 2);
  const closed = predictions.find((p) => p.mode === "closed");
  assert.ok(closed);
  assert.deepEqual(closed.searches, []);
  assert.ok(closed.metrics.elapsedMs >= 0);
  assert.equal(closed.metrics.tokens.input, null);
  assert.equal(closed.metrics.toolCalls, 3);
  const closedGrade = compare(gold, closed);
  assert.ok("matches" in closedGrade);
  assert.equal(closedGrade.matches, null);
  assert.throws(() => compare(gold, { ...closed, label: "bogus" }));
  const opened = predictions.find((p) => p.mode === "open");
  assert.ok(opened);
  assert.throws(() => compare(gold, { ...opened, searches: [] }));
  assert.throws(() => compare(gold, { ...opened, evidence: [] }));
  assert.throws(() => compare(gold, { ...closed, evidence: [doc] }));
  writeFileSync(root + "/gold", JSON.stringify([row]));
  const results = execFileSync(
    process.execPath,
    [
      "bench/grade.ts",
      "averitec",
      root + "/gold",
      root + "/run/predictions.json",
    ],
    { encoding: "utf8" },
  )
    .trim()
    .split("\n")
    .map((line) =>
      z
        .object({ mode: z.string(), correct: z.boolean() })
        .parse(JSON.parse(line)),
    );
  assert.deepEqual(results.map((r) => [r.mode, r.correct]).sort(), [
    ["closed", false],
    ["open", true],
  ]);
});
test("driver failures are recorded separately and fail the run", () => {
  const root = mkdtempSync(tmpdir() + "/failed-");
  writeFileSync(
    root + "/tasks",
    JSON.stringify(prepare("averitec", row, 0).task),
  );
  assert.throws(() =>
    execFileSync(
      process.execPath,
      [
        "bench/pair.ts",
        root + "/tasks",
        root + "/docs",
        root + "/run",
        "/usr/bin/false",
      ],
      { stdio: "ignore" },
    ),
  );
  assert.equal(
    JSON.parse(readFileSync(root + "/run/failures.json", "utf8")).length,
    2,
  );
  assert.deepEqual(
    JSON.parse(readFileSync(root + "/run/predictions.json", "utf8")),
    [],
  );
});
