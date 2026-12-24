import { readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { build } from "esbuild";

export const scenarios = readdirSync(import.meta.dirname)
  .filter((name) => name.endsWith(".scenario.js"))
  .map((name) => name.slice(0, -".scenario.js".length));
if (import.meta.main) {
  const [scenario, session] = process.argv.slice(2);
  if (!scenarios.includes(scenario) || !session) {
    console.error(
      "Usage: node web/browser/run.js <scenario> <playwright-session>",
    );
    console.error("Scenarios: " + scenarios.join(", "));
    process.exit(1);
  }

  const code = await bundleScenario(scenario);
  const result = spawnSync(
    "playwright-cli",
    ["-s=" + session, "run-code", code],
    {
      stdio: "inherit",
    },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
export async function bundleScenario(scenario) {
  const { outputFiles } = await build({
    entryPoints: [join(import.meta.dirname, scenario + ".scenario.js")],
    bundle: true,
    format: "iife",
    globalName: "armillaryBrowserScenario",
    write: false,
  });
  return `async (page) => {
${outputFiles[0].text}
  return armillaryBrowserScenario.default(page);
}`;
}
