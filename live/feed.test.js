import test from "node:test";
import assert from "node:assert/strict";
import { feed } from "./feed.js";
test("a private feed streams before completion and reconnects without duplicating steps", async (t) => {
  const { url, publish, close } = await feed("test page");
  t.after(close);
  assert.equal((await fetch(new URL("/favicon.ico", url))).status, 204);
  assert.equal((await fetch(new URL("/", url))).status, 404);
  assert.equal(await (await fetch(url)).text(), "test page");
  const data = new URL("events", url);
  const read = async (headers = {}) => {
    const res = await fetch(data, { headers });
    const reader = res.body.getReader();
    const chunk = await reader.read();
    await reader.cancel();
    return new TextDecoder().decode(chunk.value);
  };
  publish({ type: "claim", text: "Airport" });
  assert.match(await read(), /Airport/);
  const pending = read({ "Last-Event-ID": "1" });
  publish({ type: "web", text: "flights" });
  const next = await pending;
  assert.match(next, /flights/);
  assert.doesNotMatch(next, /Airport/);
  publish({ type: "report" });
  assert.match(await read({ "Last-Event-ID": "2" }), /"restored":true/);
});

import { webEvent } from "./feed.js";
test("find-in-page is distinct from a search even if Codex includes a query", () => {
  assert.deepEqual(
    webEvent({
      query: "'Sunday'",
      action: { type: "find_in_page", pattern: "Sunday" },
    }),
    { type: "web", search: false, text: "Sunday" },
  );
  assert.deepEqual(
    webEvent({ action: { type: "search", queries: ["a", "b"] } }),
    { type: "web", search: true, text: "a\nb" },
  );
});
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
test("the runner receives the claim and plan as previewed even after a file edit", async () => {
  const { snapshot } = await import("./inputs.js");
  const root = mkdtempSync(tmpdir() + "/preview-");
  const file = root + "/claim",
    plan = root + "/plan";
  writeFileSync(file, "claim A");
  writeFileSync(plan, '{"model":"a"}');
  const prepared = snapshot(plan, file);
  writeFileSync(file, "claim B");
  writeFileSync(plan, '{"model":"b"}');
  assert.deepEqual(prepared, { claim: "claim A", plan: { model: "a" } });
});
