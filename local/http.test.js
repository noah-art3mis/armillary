import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "./http.js";
test("restarting the preview on a selected loopback port keeps saved links usable", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "restart-"));
  t.after(() => rm(dir, { recursive: true }));
  const first = await serve({ dir, env: {} });
  await first.close();
  const next = await serve({
    dir,
    env: { ARMILLARY_PORT: new URL(first.origin).port },
  });
  t.after(next.close);
  assert.equal(next.origin, first.origin);
});
test("random AVeriTeC returns only a blind claim and never starts a case", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "picker-"));
  const { origin, close } = await serve({
    dir: join(dir, "local"),
    collectionDir: dir,
    env: {},
  });
  t.after(async () => {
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
  assert.deepEqual(await (await pick()).json(), { claim, id: "averitec-0" });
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
  assert.deepEqual(await (await pick()).json(), {
    claim,
    id: "averitec-0",
    endPublishedDate: "2025-01-01T00:00:00.000Z",
  });
  assert.deepEqual(
    (await (await fetch(origin + "/api/config")).json()).cases,
    [],
  );
});
test("loopback browser can investigate, stream, download and delete, cross-site callers cannot", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "browser-"));
  const { origin, close } = await serve({
    dir,
    env: { ARMILLARY_OPENROUTER_API_KEY: "fictional" },
  });
  t.after(async () => {
    await close();
    await rm(dir, { recursive: true });
  });
  const request = (url, body, headers = {}) =>
    fetch(origin + "/api/" + url, {
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
      headers: { origin, "content-type": "application/json", ...headers },
    });
  const intake = await request("cases", {
    provider: "openrouter",
    text: "When?",
    place: " North Bay ",
    time: "2026-05-12T12:00",
  });
  assert.equal(intake.status, 201);
  const submission = await intake.json();
  const paused = await (await request("cases/" + submission.id)).json();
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
    (await (await request("config")).json()).providers.map((p) => p.id),
    ["airport", "openrouter"],
  );
  const { id, start } = await (await request("cases", sample)).json();
  const path = "cases/" + id;
  assert.equal((await (await request(path)).json()).status, "paused");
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
  const saved = await (await request(path)).json();
  const file = await fetch(
    origin + saved.events.find((e) => e.original).original,
  );
  assert.match(file.headers.get("content-disposition"), /attachment/);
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
  t.after(async () => {
    await close();
    await rm(dir, { recursive: true });
  });
  const config = await (await fetch(origin + "/api/config")).json();
  assert.deepEqual(config.searchProviders, [
    { id: "exa", label: "Exa", available: true },
  ]);
  const submit = (fields) =>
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
  const { id } = await (
    await submit({ modelId, searchProvider: "exa" })
  ).json();
  const state = await (await fetch(origin + "/api/cases/" + id)).json();
  assert.equal(state.modelId, modelId);
  assert.equal(state.searchProvider, "exa");
  const sample = await (await submit({})).json();
  assert.equal(sample.modelId, "deepseek/deepseek-v4.1-flash-1214");
});
test("saved plan investigations are read-only after removing the provider", async (t) => {
  const { openStore } = await import("./store.js");
  const { library } = await import("./library.js");
  const dir = await mkdtemp(join(tmpdir(), "old-provider-"));
  const db = openStore(dir);
  db.save({
    id: "abc",
    provider: "chatgpt",
    status: "paused",
    events: [{ id: "claim", type: "claim", title: "Airport" }],
  });
  db.close();
  const app = library({ dir });
  t.after(async () => {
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
  t.after(async () => {
    await close();
    await rm(dir, { recursive: true, force: true });
  });
  const { providers, searchProviders } = await (
    await fetch(origin + "/api/config")
  ).json();
  assert.equal(providers.find((p) => p.id === "openrouter").available, false);
  assert.equal(searchProviders.find((p) => p.id === "exa").available, false);
});
