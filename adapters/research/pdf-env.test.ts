import { test } from "vitest";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { extract } from "./documents.ts";
test(
  "the PDF subprocess receives no server credentials",
  { skip: process.platform === "win32" },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "pdf-helper-"));
    const env = process.env;
    t.onTestFinished(() => {
      process.env = env;
      return rm(dir, { recursive: true });
    });
    await writeFile(
      join(dir, "pdftotext"),
      '#!/bin/sh\n/bin/cat >/dev/null\nprintf "<pre>%s</pre>" "${ARMILLARY_TEST_SECRET-clean}"',
      { mode: 0o700 },
    );
    process.env = { ...env, PATH: dir, ARMILLARY_TEST_SECRET: "sentinel" };
    assert.equal(
      (await extract(Buffer.from("fixture"), "application/pdf")).text,
      "clean",
    );
  },
);
