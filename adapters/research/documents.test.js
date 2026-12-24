import { test } from "vitest";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { documents, publicAddress } from "./documents.ts";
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
test("readers reject nonpublic destinations and credentials", async () => {
  for (const ip of ["127.0.0.1", "10.2.3.4", "::1", "::ffff:169.254.169.254"])
    assert.equal(publicAddress(ip), false);
  assert.equal(publicAddress("1.1.1.1"), true);
  const docs = documents(mkdtempSync(tmpdir() + "/armillary-doc-"), () =>
    assert.fail(),
  );
  for (const value of [
    "http://example.org",
    "https://user@example.org",
    "https://127.0.0.1",
    "https://[::1]",
    "file:///tmp",
  ])
    await assert.rejects(docs.read(value), /public HTTPS/);
});
test("PDF captures expose readable passages when pdftotext is installed", async (t) => {
  const { spawnSync } = await import("node:child_process");
  if (spawnSync("pdftotext", ["-v"]).error) return t.skip("no pdftotext");
  const body = Buffer.from(
    [
      "%PDF-1.4",
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
      "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
      "4 0 obj << /Length 46 >> stream",
      "BT /F1 10 Tf 10 20 Td (Public document) Tj ET",
      "endstream endobj",
      "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
      "trailer << /Root 1 0 R >>",
      "%%EOF",
    ].join("\n"),
  );
  const docs = documents(
    mkdtempSync(tmpdir() + "/armillary-pdf-"),
    async () => ({ body, mime: "application/pdf" }),
  );
  const doc = await docs.read("https://example.org/source.pdf");
  assert.match(doc.text, /Public document/);
});
test("follow archive redirects with their final base and one deadline, rejecting loops and private targets", async () => {
  const dir = mkdtempSync(tmpdir() + "/armillary-redirect-");
  const signals = new Set();
  const docs = documents(dir, async (url, signal) => {
    signals.add(signal);
    if (url.endsWith("/page")) return { redirect: "/snapshot/article" };
    if (url.endsWith("/bad")) return { redirect: "https://127.0.0.1/a" };
    if (url.endsWith("/loop")) return { redirect: "/loop" };
    return {
      mime: "text/html",
      body: Buffer.from('<a href="statement">Statement</a>'),
    };
  });
  const page = await docs.read("https://example.org/page");
  assert.equal(page.finalUrl, "https://example.org/snapshot/article");
  assert.equal(page.links[0].url, "https://example.org/snapshot/statement");
  assert.equal(signals.size, 1);
  await assert.rejects(docs.read("https://example.org/bad"), /public HTTPS/);
  await assert.rejects(docs.read("https://example.org/loop"), /loop/);
});
