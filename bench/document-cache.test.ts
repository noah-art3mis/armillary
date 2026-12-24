import { test } from "vitest";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { documents } from "./document-cache.ts";
test("read a page, follow only its saved links and check the actual text offline", async () => {
  const dir = mkdtempSync(tmpdir() + "/armillary-doc-");
  const root = "https://example.org/check",
    article = "https://example.org/snapshot/check",
    url = "https://example.org/snapshot/letter";
  const requests: string[] = [];
  const docs = documents(dir, async (address) => {
    requests.push(address);
    if (address === root) return { redirect: article };
    return {
      mime: "text/html",
      body: Buffer.from(
        address === article
          ? '<title>Check</title><a href="letter#part">Original</a><script>Hidden</script>'
          : "<p>I have <strong>resigned</strong>.</p>",
      ),
    };
  });
  await assert.rejects(docs.follow(root, url));
  const check = await docs.read(root);
  assert.equal(check.finalUrl, article);
  assert.equal(check.links[0].url, url);
  assert.equal(check.links[0].label, "Original");
  assert.ok(check.text !== null);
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
  assert.deepEqual(requests, [root, article, url]);
});
