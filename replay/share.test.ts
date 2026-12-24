import { test } from "vitest";
import assert from "node:assert/strict";
import { archive } from "./archive.ts";
import { shareLink, readLink, shareCode, readCode } from "./share.ts";
const at = "2026-12-19T02:00:00.000Z";
const data = archive({
  plan: { model: "fixture", strategy: "primary-first", evidence: "live-web" },
  events: [
    { type: "claim", text: "São Paulo 🪐 東京 #?", at },
    { type: "start", at },
    { type: "failed", at },
  ],
  report: null,
  metrics: { status: "failed", toolCalls: 0 },
});
test("share links carry the complete replay in a URL-safe fragment", async () => {
  const link = new URL(await shareLink(data, "https://example.org/armillary/"));
  assert.equal(link.search, "");
  assert.match(link.hash, /^#run=[a-zA-Z0-9_-]+$/);
  assert.deepEqual(await readLink(link.hash), data);
  await assert.rejects(readLink(link.hash.slice(0, -5)));
  await assert.rejects(readLink("#run=oops"));
});
test("codes and links import offline, including whitespace from wrapped text", async () => {
  const code = await shareCode(data);
  assert.match(code, /^armillary1\.[\w-]+$/);
  assert.deepEqual(
    await readCode(" " + code.slice(0, 30) + "\r\n" + code.slice(30) + " "),
    data,
  );
  assert.deepEqual(
    await readCode(await shareLink(data, "https://example.org/")),
    data,
  );
  await assert.rejects(readCode(code.replace("armillary1.", "armillary2.")));
  await assert.rejects(readCode("bad code"));
});
