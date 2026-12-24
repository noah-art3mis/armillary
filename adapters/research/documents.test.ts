import { test } from "vitest";
import assert from "node:assert/strict";
import { extract, publicAddress, retrieve } from "./documents.ts";
test("readers reject nonpublic destinations and credentials", async () => {
  for (const ip of ["127.0.0.1", "10.2.3.4", "::1", "::ffff:169.254.169.254"])
    assert.equal(publicAddress(ip), false);
  assert.equal(publicAddress("1.1.1.1"), true);
  for (const value of [
    "http://example.org",
    "https://user@example.org",
    "https://127.0.0.1",
    "https://[::1]",
    "file:///tmp",
  ])
    await assert.rejects(retrieve(value, assert.fail), /public HTTPS/);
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
  const doc = await extract(
    body,
    "application/pdf",
    "https://example.org/source.pdf",
  );
  assert.ok(doc.text);
  assert.match(doc.text, /Public document/);
});
test("follow archive redirects with their final base and one deadline, rejecting loops and private targets", async () => {
  const signals = new Set();
  const download: Parameters<typeof retrieve>[1] = async (url, signal) => {
    signals.add(signal);
    if (url.endsWith("/page")) return { redirect: "/snapshot/article" };
    if (url.endsWith("/bad")) return { redirect: "https://127.0.0.1/a" };
    if (url.endsWith("/loop")) return { redirect: "/loop" };
    return {
      mime: "text/html",
      body: Buffer.from('<a href="statement">Statement</a>'),
    };
  };
  const { body, mime, finalUrl } = await retrieve(
    "https://example.org/page",
    download,
  );
  assert.equal(finalUrl, "https://example.org/snapshot/article");
  const page = await extract(body, mime, finalUrl);
  assert.equal(page.links?.[0].url, "https://example.org/snapshot/statement");
  assert.equal(signals.size, 1);
  await assert.rejects(
    retrieve("https://example.org/bad", download),
    /public HTTPS/,
  );
  await assert.rejects(retrieve("https://example.org/loop", download), /loop/);
});
