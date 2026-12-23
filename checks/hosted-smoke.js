import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { start } from "../hosted/server.js";
import { defaultModel } from "../adapters/openrouter/catalog.js";
const dir = await mkdtemp(join(tmpdir(), "armillary-browser-"));
const server = await start({
  dir,
  preview: true,
  env: {
    PORT: "0",
    ARMILLARY_SECRET: "fixture",
    ARMILLARY_OPENROUTER_API_KEY: "fixture",
    ARMILLARY_EXA_API_KEY: "fixture",
    GUEST_ALLOWED_MODELS: defaultModel,
    GUEST_CASE_BUDGET_USD: "0.20",
    GUEST_DAILY_CASES: "3",
    GLOBAL_DAILY_BUDGET_USD: "2",
  },
  request() {
    throw Error("Unexpected outbound request");
  },
});
const cli = async (...args) =>
  (
    await promisify(execFile)(
      "playwright-cli",
      ["-s=hosted-" + process.pid, ...args],
      { cwd: dir },
    )
  ).stdout;
try {
  await cli("open", server.origin);
  const code = await readFile(
    new URL("../hosted/check.browser.js", import.meta.url),
    "utf8",
  );
  const result = await cli("run-code", code.trim().replace(/;$/, ""));
  if (!result.startsWith('### Result\n"Hosted passed"'))
    throw Error(result.split("### Ran")[0]);
  console.log("Hosted passed");
} finally {
  await cli("close").catch(() => {});
  await server.close();
  await rm(dir, { recursive: true, force: true });
}
