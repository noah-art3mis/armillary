import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { documents } from "./document-cache.js";
test("read a page, follow only its saved links and check the actual text offline", async () => {
  const dir = mkdtempSync(tmpdir() + "/armillary-doc-");
  const root = "https://example.org/check",
    url = "https://example.org/letter";
  let calls = 0;
  const docs = documents(dir, async (address) => {
    calls++;
    return {
      mime: "text/html",
      body: Buffer.from(
        address === root
          ? '<title>Check</title><a href="/letter#part">Original</a><script>Hidden</script>'
          : "<p>I have <strong>resigned</strong>.</p>",
      ),
    };
  });
  await assert.rejects(docs.follow(root, url));
  const check = await docs.read(root);
  assert.equal(check.links[0].url, url);
  assert.equal(check.links[0].label, "Original");
  assert.ok(!check.text.includes("Hidden"));
  await assert.rejects(docs.follow(root, "https://example.org/other"));
  const letter = await docs.follow(root, url);
  assert.equal(letter.parent, root);
  assert.match(letter.sha256, /^[0-9a-f]{64}$/);
  assert.match(readFileSync(dir + "/" + letter.file, "utf8"), /<strong>/);
  const offline = documents(dir, () => {
    throw Error("no network");
  });
  assert.equal((await offline.read(url)).text, letter.text);
  assert.equal(offline.match(url + "#part", "I have resigned."), true);
  assert.equal(offline.match(url, "I resigned"), false);
  assert.equal(offline.match("https://example.org/no", "Nothing"), null);
  assert.equal(calls, 2);
});
