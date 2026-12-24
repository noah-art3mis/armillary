import { z } from "zod";
import { caseState } from "../checks/fixtures/cases.ts";
import { caseBody, configBody, responseJSON } from "../checks/fixtures/http.ts";
import { present } from "../checks/fixtures/present.ts";
import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "./http.ts";
test("restarting the preview on a selected loopback port keeps saved links usable", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "restart-"));
  t.onTestFinished(() => rm(dir, { recursive: true }));
  const first = await serve({ dir, env: {} });
  await first.close();
  const next = await serve({
    dir,
    env: { ARMILLARY_PORT: new URL(first.origin).port },
  });
  t.onTestFinished(next.close);
  assert.equal(next.origin, first.origin);
});
test("AVeriTeC lists blind claims and reveals only a matching reference on request and never starts a case", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "picker-"));
  const { origin, close } = await serve({
    dir: join(dir, "local"),
    collectionDir: dir,
    env: {},
  });
  t.onTestFinished(async () => {
    await close();
    await rm(dir, { recursive: true });
  });
  const pick = () => fetch(origin + "/api/averitec");
  const path = join(dir, "averitec-dev.json");
  assert.equal((await pick()).status, 503);
  await writeFile(path, JSON.stringify([{ claim: " " }]));
  assert.equal((await pick()).status, 503);
  const claim = "North Bay reopened.";
  await writeFile(
    path,
    JSON.stringify([{ claim, label: "Supported", questions: ["hidden"] }]),
  );
  assert.deepEqual(await responseJSON(await pick()), [
    { claim, id: "averitec-0" },
  ]);
  await writeFile(
    path,
    JSON.stringify([
      {
        claim,
        claim_date: "31-12-2024",
        label: "Supported",
        questions: ["hidden"],
      },
    ]),
  );
  assert.deepEqual(await responseJSON(await pick()), [
    {
      claim,
      date: "2024-12-31",
      id: "averitec-0",
      endPublishedDate: "2025-01-01T00:00:00.000Z",
    },
  ]);
  const reference = () => fetch(origin + "/api/averitec/0");
  assert.equal(
    z.object({ label: z.string() }).parse(await responseJSON(await reference()))
      .label,
    "Supported",
  );
  const rows = [{ claim }, { claim: "A different claim" }];
  await writeFile(path, JSON.stringify(rows));
  const file = join(dir, "averitec-reference.json");
  await writeFile(file, JSON.stringify([{ claim: "Wrong", label: "Refuted" }]));
  assert.equal((await reference()).status, 404);
  const annotated = {
    claim,
    label: "Refuted",
    questions: [{ question: "When?", answers: [{ answer: "Yesterday" }] }],
  };
  await writeFile(file, JSON.stringify([annotated]));
  assert.deepEqual(await responseJSON(await reference()), annotated);
  assert.deepEqual(
    await responseJSON(await pick()),
    rows.map(({ claim }, i) => ({ claim, id: "averitec-" + i })),
  );
  assert.deepEqual(
    configBody.parse(await responseJSON(await fetch(origin + "/api/config")))
      .cases,
    [],
  );
});
test("case comparison joins matching metadata without exposing answers or verdicts", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "comparison-"));
  const { origin, close } = await serve({
    dir: join(dir, "local"),
    collectionDir: dir,
    env: {},
  });
  t.onTestFinished(async () => {
    await close();
    await rm(dir, { recursive: true });
  });
  const claim = "North Bay reopened.";
  const row = {
    claim,
    label: "Supported",
    speaker: "Pat",
    location_ISO_code: "CA",
    reporting_source: "Bay News",
    claim_types: ["Numerical Claim"],
    fact_checking_strategies: ["Consultation"],
    required_reannotation: false,
    questions: [
      {
        answers: [
          { answer: "Hidden", answer_type: "Boolean", source_medium: "PDF" },
          { answer_type: "Boolean", source_medium: "Video" },
        ],
      },
      { answers: [{ answer_type: "Extractive", source_medium: "PDF" }] },
    ],
  };
  await writeFile(
    join(dir, "averitec-dev.json"),
    JSON.stringify([
      { claim },
      { claim: "Different" },
      row,
      { claim },
      { claim },
    ]),
  );
  await writeFile(
    join(dir, "averitec-reference.json"),
    JSON.stringify([
      row,
      row,
      null,
      { claim, label: "Supported", questions: {} },
      { claim, label: "Supported", questions: [null, { answers: [null] }] },
    ]),
  );
  const list = await responseJSON(await fetch(origin + "/api/averitec"));
  const metadata = {
    speaker: "Pat",
    location: "CA",
    reportingSource: "Bay News",
    types: ["Numerical Claim"],
    strategies: ["Consultation"],
    reannotation: false,
    answerTypes: ["Boolean", "Extractive"],
    formats: ["PDF", "Video"],
  };
  assert.deepEqual(list, [
    { claim, id: "averitec-0", metadata },
    { claim: "Different", id: "averitec-1" },
    { claim, id: "averitec-2", metadata },
    { claim, id: "averitec-3" },
    { claim, id: "averitec-4" },
  ]);
});
test("loopback browser can investigate, stream, download and delete, cross-site callers cannot", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "browser-"));
  const { origin, close } = await serve({
    dir,
    env: {
      ARMILLARY_OPENROUTER_API_KEY: "fictional",
      ARMILLARY_EXA_API_KEY: "fictional",
    },
  });
  t.onTestFinished(async () => {
    await close();
    await rm(dir, { recursive: true });
  });
  const request = (
    url: string,
    body?: object,
    headers: Record<string, string> = {},
  ) =>
    fetch(origin + "/api/" + url, {
      method: body ? "POST" : "GET",
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { origin, "content-type": "application/json", ...headers },
    });
  assert.equal(
    (
      await request("cases", {
        provider: "openrouter",
        files: [
          { name: "bad.dat", type: "application/octet-stream", data: "YQ==" },
        ],
      })
    ).status,
    400,
  );
  const intake = await request("cases", {
    provider: "openrouter",
    text: "When?",
    place: " North Bay ",
    time: "2026-05-12T12:00",
  });
  assert.equal(intake.status, 201);
  const submission = caseBody.parse(await responseJSON(intake));
  const paused = caseBody.parse(
    await responseJSON(await request("cases/" + submission.id)),
  );
  assert.equal(paused.status, "paused");
  assert.equal(paused.events[0].time, "2026-05-12T12:00");
  assert.equal(paused.events[0].place, "North Bay");
  const sample = { provider: "airport" };
  assert.equal(
    (await request("cases", sample, { origin: "https://example.com" })).status,
    403,
  );
  assert.equal(
    (await request("config", undefined, { "Sec-Fetch-Site": "cross-site" }))
      .status,
    403,
  );
  assert.equal(
    (await request("cases", { provider: "openrouter" })).status,
    400,
  );
  assert.equal(
    (
      await request("cases", {
        ...sample,
        files: [{ name: "a", type: "image/png", data: "YWJj" }],
      })
    ).status,
    400,
  );
  assert.deepEqual(
    configBody
      .parse(await responseJSON(await request("config")))
      .providers.map((p) => p.id),
    ["airport", "openrouter"],
  );
  const { id, start } = caseBody.parse(
    await responseJSON(await request("cases", sample)),
  );
  const path = "cases/" + id;
  assert.equal(
    caseBody.parse(await responseJSON(await request(path))).status,
    "paused",
  );
  assert.match(
    await (await request(path + "/events")).text(),
    /"status":"paused"/,
  );
  const stream = await (await request(path + "/events?start=" + start)).text();
  assert.match(stream, /"status":"done"/);
  assert.equal(
    (await request(path, { action: "correct", text: "legacy" })).status,
    400,
  );
  assert.equal(
    (await request(path, { action: "message", text: "" })).status,
    400,
  );
  const saved = caseBody.parse(await responseJSON(await request(path)));
  const file = await fetch(
    origin + present(saved.events.find((e) => e.original)?.original),
  );
  assert.match(present(file.headers.get("content-disposition")), /attachment/);
  assert.ok((await file.text()).length);
  assert.equal(
    (
      await fetch(origin + "/api/" + path, {
        method: "DELETE",
        headers: { origin },
      })
    ).status,
    204,
  );
  assert.equal((await request(path)).status, 404);
});
test("case intake saves the chosen model and exposes only Exa availability", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "choice-"));
  const { origin, close } = await serve({
    dir,
    env: {
      ARMILLARY_OPENROUTER_API_KEY: "sample",
      ARMILLARY_EXA_API_KEY: "private",
    },
  });
  t.onTestFinished(async () => {
    await close();
    await rm(dir, { recursive: true });
  });
  const config = configBody.parse(
    await responseJSON(await fetch(origin + "/api/config")),
  );
  assert.deepEqual(config.searchProviders, [
    { id: "exa", label: "Exa", available: true },
  ]);
  const submit = (fields: object) =>
    fetch(origin + "/api/cases", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({
        provider: "openrouter",
        text: "Fictional",
        ...fields,
      }),
    });
  assert.equal((await submit({ modelId: "invalid" })).status, 400);
  assert.equal((await submit({ searchProvider: "invalid" })).status, 400);
  const modelId = "meta/muse-ember-1.1";
  const { id } = caseBody.parse(
    await responseJSON(await submit({ modelId, searchProvider: "exa" })),
  );
  const state = caseBody.parse(
    await responseJSON(await fetch(origin + "/api/cases/" + id)),
  );
  assert.equal(state.modelId, modelId);
  assert.equal(state.searchProvider, "exa");
  const blind = caseBody.parse(
    await responseJSON(await submit({ benchmark: true })),
  );
  assert.equal(blind.benchmark, true);
  assert.equal(blind.sampleId, undefined);
  const sample = caseBody.parse(await responseJSON(await submit({})));
  assert.equal(sample.modelId, "deepseek/deepseek-v4.1-flash-1214");
});
test("saved plan investigations are read-only after removing the provider", async (t) => {
  const { openStore } = await import("../adapters/sqlite/investigations.ts");
  const { openCases } = await import("../adapters/workspace.ts");
  const dir = await mkdtemp(join(tmpdir(), "old-provider-"));
  const db = openStore(dir);
  db.save(
    caseState({
      id: "abc",
      provider: "chatgpt",
      status: "paused",
      events: [
        {
          id: "claim",
          type: "claim",
          title: "Airport",
          at: "2026-01-01T00:00:00.000Z",
        },
      ],
    }),
  );
  db.close();
  const app = openCases({ dir });
  t.onTestFinished(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  assert.equal(app.get("abc").readOnly, true);
  await assert.rejects(app.act("abc", { action: "resume" }), /read-only/);
});
test("the local server ignores keys from other projects", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "private-keys-"));
  const { origin, close } = await serve({
    dir,
    env: { OPENROUTER_API_KEY: "foreign", EXA_API_KEY: "foreign" },
  });
  t.onTestFinished(async () => {
    await close();
    await rm(dir, { recursive: true, force: true });
  });
  const { providers, searchProviders } = configBody.parse(
    await responseJSON(await fetch(origin + "/api/config")),
  );
  assert.equal(providers.find((p) => p.id === "openrouter")?.available, false);
  assert.equal(searchProviders.find((p) => p.id === "exa")?.available, false);
});

test("an existing investigation can be indexed and reopened without changing the case record format", async (t) => {
  const { DatabaseSync } = await import("node:sqlite");
  const { openStore } = await import("../adapters/sqlite/investigations.ts");
  const dir = await mkdtemp(join(tmpdir(), "old-library-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "investigations.sqlite");
  function write(title: string) {
    const db = new DatabaseSync(path);
    try {
      db.exec(
        "CREATE TABLE IF NOT EXISTS investigations(id TEXT PRIMARY KEY,data TEXT NOT NULL)",
      );
      db.prepare("INSERT OR REPLACE INTO investigations VALUES(?,?)").run(
        "abc",
        JSON.stringify({ id: "abc", title, status: "paused", events: [] }),
      );
    } finally {
      db.close();
    }
  }
  for (const title of ["First", "Revised"]) {
    write(title);
    const store = openStore(dir);
    try {
      assert.equal(store.titles()[0].title, title);
      assert.equal(store.list({ includeGraphs: true })[0].title, title);
      assert.equal(store.load("abc").title, title);
    } finally {
      store.close();
    }
  }
});
test("HTTP distinguishes bad input, missing cases and internal storage failures without private details", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "fault-"));
  const { origin, close } = await serve({ dir, env: {} });
  t.onTestFinished(async () => {
    await close();
    await rm(dir, { recursive: true });
  });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const url = origin + "/api/cases/abc";
  const bad = await fetch(origin + "/api/cases", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: "PRIVATE_MARKER",
  });
  assert.equal(bad.status, 400);
  assert.equal(
    z.object({ code: z.string() }).parse(await responseJSON(bad)).code,
    "invalid_request",
  );
  assert.equal((await fetch(url)).status, 404);
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(join(dir, "cases", "investigations.sqlite"));
  db.prepare("insert into investigations values (?,?)").run(
    "abc",
    "PRIVATE_MARKER",
  );
  db.close();
  const response = await fetch(url);
  assert.equal(response.status, 500);
  const incident = z.looseObject({ incidentId: z.string() });
  const body = incident.parse(await responseJSON(response));
  assert.equal(log.mock.calls.length, 1);
  assert.equal(
    incident.parse(JSON.parse(z.string().parse(log.mock.calls[0][0])))
      .incidentId,
    body.incidentId,
  );
  assert.ok(body.incidentId);
  assert.doesNotMatch(
    JSON.stringify([body, log.mock.calls[0]]),
    /PRIVATE_MARKER/,
  );
});
