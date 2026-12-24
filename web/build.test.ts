import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "vitest";

test("builds the local and hosted page without a prototype build", (t) => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const cwd = mkdtempSync(join(tmpdir(), "armillary-web-build-"));
  t.onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
  for (const directory of [
    "docs",
    "licenses",
    "node_modules",
    "package.json",
    "prototype",
    "replay",
    "ui",
    "web",
  ])
    symlinkSync(join(root, directory), join(cwd, directory), "junction");

  symlinkSync(join(root, "build.ts"), join(cwd, "build.ts"));
  execFileSync(process.execPath, ["build.ts", "--live"], { cwd });
  assert.deepEqual(readdirSync(join(cwd, "dist")), ["local"]);
  const html = readFileSync(join(cwd, "dist/local/index.html"), "utf8");
  assert.match(html, /<link rel="stylesheet" href="\.\/app\.css">/);
  assert.match(html, /<script defer src="\.\/app\.js"><\/script>/);
  assert.match(html, /<template id="method-data">/);
  assert.doesNotMatch(html, /id="show-example"/);
});
