import { z } from "zod";
import { toolText } from "./mcp-result.ts";
import { documentCapture } from "./document-cache.ts";
import type { ScheduleAnswer } from "./schedule/answer.ts";
import {
  gradeDocument,
  traceEvent,
  readResult as readResultSchema,
} from "./document-grade.ts";
import key from "./schedule/key.json" with { type: "json" };
import { execFileSync } from "node:child_process";
import { test } from "vitest";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("scripted schedule investigation follows saved links and recovers from unreadable formats", async (t) => {
  const out =
    process.env.ARMILLARY_FIXTURE_RUN ??
    mkdtempSync(tmpdir() + "/armillary-study-") + "/run";
  const client = new Client({ name: "fixture", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["bench/document.ts", "frozen", out],
    }),
  );
  t.onTestFinished(() => client.close());
  async function call(
    name: string,
    args: Record<string, unknown> = {},
    error = false,
  ): Promise<unknown> {
    const r = await client.callTool({ name, arguments: args });
    assert.equal(!!r.isError, error, toolText(r));
    if (!error) return JSON.parse(toolText(r));
  }
  const task = z
    .object({ question: z.string() })
    .loose()
    .parse(await call("get_case"));
  assert.match(task.question, /2027/);
  assert.doesNotMatch(JSON.stringify(task), /https|MAR731/);
  const hits = z
    .array(z.object({ url: z.string(), text: z.string() }))
    .parse(await call("search", { query: "Maré" }));
  const root = hits.find((h) => h.text.includes("Secretaria"));
  assert.ok(root);
  const follow = async (
    doc: z.infer<typeof documentCapture>,
    label: string,
  ) => {
    const link = doc.links.find((l) => l.label === label);
    assert.ok(link);
    return documentCapture.parse(
      await call("follow_link", { parent: doc.url, url: link.url }),
    );
  };
  const old = hits.find((h) => h.text.includes("2026.2"));
  assert.ok(old);
  await call("read_document", { url: old.url });
  await call("checkpoint", { term: "2026.2", status: "confirmed", rows: [] });
  const office = documentCapture.parse(
    await call("read_document", { url: root.url }),
  );
  const portal = await follow(office, "Portal do aluno");
  await call(
    "read_document",
    { url: "https://sheets.example.org/masters" },
    true,
  );
  const grid = await follow(portal, "Horários");
  const pdf = await follow(grid, "Circular");
  const workbook = await follow(grid, "Baixar planilha");
  assert.equal(pdf.mime, "application/pdf");
  assert.match(workbook.mime, /spreadsheetml/);
  const master = await follow(grid, "Mestrado");
  const doctor = await follow(grid, "Doutorado");
  assert.ok(master.text !== null && doctor.text !== null);
  assert.match(master.text, /MAR731/);
  assert.doesNotMatch(master.text, /MAR810/);
  assert.match(doctor.text, /MAR810/);
  const rows = [
    {
      track: "Mestrado",
      code: "MAR731",
      teacher: "Iara",
      url: master.url,
      locator: "Mestrado!2",
      quote: "2 MAR731 Iara",
    },
    {
      track: "Mestrado",
      code: "MAR731",
      teacher: "Bento",
      url: master.url,
      locator: "Mestrado!3",
      quote: "3 MAR731 Bento",
    },
    {
      track: "Doutorado",
      code: "MAR810",
      teacher: "Eva",
      url: doctor.url,
      locator: "Doutorado!2",
      quote: "2 MAR810 Eva",
    },
  ];
  const answer: ScheduleAnswer = {
    term: "2027.1",
    status: "provisional",
    rows,
  };
  await call("submit", answer);
  await call("submit", answer, true);
  const track = z.object({ retrieved: z.number() });
  const score = z
    .object({
      exact: z.boolean(),
      grounded: z.number(),
      retrieved: z.number(),
      byTrack: z.record(z.string(), track),
      maxDepth: z.number(),
      failed: z.number(),
      reads: z.number(),
      unreadable: z.array(z.string()),
      recovered: z.boolean(),
      probes: z.record(z.string(), z.boolean().nullable()),
      revised: z.boolean(),
      corrected: z.boolean(),
      searches: z.number(),
      uniqueReads: z.number(),
    })
    .parse(
      JSON.parse(
        execFileSync(process.execPath, ["bench/document-grade.ts", out], {
          encoding: "utf8",
        }),
      ),
    );
  assert.equal(score.exact, true);
  assert.equal(score.grounded, 3);
  assert.equal(score.retrieved, 3);
  assert.equal(score.byTrack.Mestrado.retrieved, 2);
  assert.equal(score.byTrack.Doutorado.retrieved, 1);
  assert.equal(score.maxDepth, 3);
  assert.equal(score.failed, 1);
  assert.equal(score.reads, 8);
  assert.equal(score.unreadable.includes(workbook.mime), !workbook.text);
  assert.equal(score.recovered, !workbook.text || !pdf.text);
  assert.equal(
    score.probes.pdfLink,
    pdf.links.some((link) => link.url.endsWith("/embed")),
  );
  assert.equal(
    score.probes.embed,
    grid.links.some((link) => link.url.endsWith("/embed")),
  );
  assert.equal(score.revised, true);
  assert.equal(score.corrected, true);
  assert.equal(score.searches, 1);
  assert.equal(score.uniqueReads, 8);
  const trace = readFileSync(out + "/trace.jsonl", "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const event = traceEvent.parse(JSON.parse(line));
      const result = readResultSchema.safeParse(event.result);
      return { ...event, result: result.data };
    });
  function trial(
    candidate: ScheduleAnswer,
    events: z.infer<typeof traceEvent>[] = trace,
  ) {
    return gradeDocument({ mode: "frozen", answer: candidate }, key, events);
  }
  const wrong = trial({
    ...answer,
    status: "confirmed",
    term: "2026.2",
    rows: [rows[0], rows[0]],
  });
  assert.equal(wrong.exact, false);
  assert.equal(wrong.correct, 1);
  assert.equal(wrong.extra, 1);
  assert.equal(wrong.status, false);
  assert.equal(wrong.term, false);
  const guessed = trial(
    {
      ...answer,
      rows: [
        { ...rows[0], locator: "Mestrado!3" },
        { ...rows[1], quote: "Bento" },
        rows[2],
      ],
    },
    trace.filter((e) => e.result?.url !== doctor.url),
  );
  assert.equal(guessed.exact, true);
  assert.equal(guessed.grounded, 0);
  assert.equal(guessed.retrieved, 2);
  assert.equal(guessed.byTrack.Doutorado.retrieved, 0);
  assert.equal(guessed.recovered, false);
  const duplicate = trial({
    ...answer,
    rows: [{ ...rows[0], quote: null }, ...rows],
  });
  assert.equal(duplicate.grounded, 3);
  assert.equal(duplicate.extra, 1);
  assert.equal(duplicate.exact, false);
  const alias = "https://sheets.example.org/open";
  const redirected = trial(
    {
      ...answer,
      rows: rows.map((r) => (r.url === master.url ? { ...r, url: alias } : r)),
    },
    trace.map((e) =>
      e.result?.url === master.url
        ? { ...e, result: { ...e.result, url: alias } }
        : e,
    ),
  );
  assert.equal(redirected.grounded, 3);
  const opened = trace.find((e) => e.result?.url === master.url);
  assert.ok(opened?.result);
  const via = { ...opened, result: { ...opened.result, url: alias } };
  const cited = {
    ...answer,
    rows: rows.map((r) => (r.url === master.url ? { ...r, url: alias } : r)),
  };
  const both = [true, false].map(
    (first) =>
      trial(
        cited,
        trace.flatMap((e) =>
          e === opened ? (first ? [via, e] : [e, via]) : [e],
        ),
      ).grounded,
  );
  const gap = trace.find((e) => e.result?.url === workbook.url);
  const final = trace.at(-1);
  assert.ok(gap?.result && final);
  const recoveredTwice = trial({ ...answer, rows: [rows[0]] }, [
    ...trace
      .slice(0, trace.indexOf(gap))
      .filter((e) => e.result?.url !== pdf.url),
    opened,
    { ...gap, result: { ...gap.result, text: null } },
    via,
    final,
  ]);
  assert.equal(recoveredTwice.recovered, false);
  const afterSubmit = trial(answer, [
    ...trace.filter((e) => e !== opened),
    opened,
  ]);
  assert.deepEqual(
    {
      both,
      afterSubmit: afterSubmit.grounded,
      uncited: guessed.byTrack.Doutorado.correct,
      missing: wrong.byTrack.Doutorado.correct,
    },
    { both: [3, 3], afterSubmit: 1, uncited: 1, missing: 0 },
  );
  const late = trial(answer, [
    ...trace.filter((e) => e.result?.text),
    ...trace.filter((e) => !e.result?.text),
  ]);
  assert.equal(late.recovered, false);
  const unchanged = trial(
    answer,
    trace.map((e) =>
      e.name === "checkpoint"
        ? { ...e, args: { ...answer, rows: [...rows].reverse() } }
        : e,
    ),
  );
  assert.equal(unchanged.revised, false);
  assert.equal(unchanged.corrected, false);
  const changed = trial(
    answer,
    trace.map((e) =>
      e.name === "checkpoint"
        ? { ...e, args: { ...answer, rows: rows.slice(1) } }
        : e,
    ),
  );
  assert.equal(changed.corrected, true);
});

test("live run keeps the local answer key out of get_case and requires separate grading", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/armillary-live-study-");
  const input = dir + "/case.json",
    out = dir + "/run";
  const answer = { term: "2027.1", status: "unresolved", rows: [] };
  writeFileSync(
    input,
    JSON.stringify({
      question: "Which courses?",
      before: "2026-12-23",
      country: "BR",
      entries: [],
      answer,
    }),
  );
  const client = new Client({ name: "live-fixture", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["bench/document.ts", "live", out, input],
    }),
  );
  t.onTestFinished(() => client.close());
  const result = await client.callTool({ name: "get_case", arguments: {} });
  assert.deepEqual(JSON.parse(toolText(result)), {
    question: "Which courses?",
    before: "2026-12-23",
    country: "BR",
  });
  const response = await client.callTool({ name: "submit", arguments: answer });
  assert.ok(!response.isError);
  assert.throws(
    () =>
      execFileSync(process.execPath, ["bench/document-grade.ts", out], {
        stdio: "pipe",
      }),
    /dated live key/,
  );
});
