import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { browserSession } from "./browser-session.js";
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
try {
  await browserSession(dir, server.origin, "hosted", {
    file: "hosted/check.browser.js",
    expected: "Hosted passed",
  });
} finally {
  await server.close();
  await rm(dir, { recursive: true, force: true });
}
