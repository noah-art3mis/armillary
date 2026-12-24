import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { build } from "esbuild";

const root = resolve(import.meta.dirname, "../..");
const extension = ".scenario.ts";
export const scenarios = readdirSync(import.meta.dirname)
  .filter((name) => name.endsWith(extension))
  .map((name) => name.slice(0, -extension.length));

export function scenarioFile(name: string) {
  if (!scenarios.includes(name))
    throw Error("Unknown browser scenario: " + name);
  return "web/browser/" + name + extension;
}

export async function bundleCheck(file: string) {
  const { outputFiles } = await build({
    entryPoints: [resolve(root, file)],
    bundle: true,
    format: "iife",
    globalName: "armillaryBrowserCheck",
    write: false,
  });
  return `async (page) => {
${outputFiles[0].text}
  return armillaryBrowserCheck.default(page);
}`;
}

const exec = promisify(execFile);
export async function playwright(
  session: string,
  cwd: string,
  ...args: string[]
) {
  return (await exec("playwright-cli", ["-s=" + session, ...args], { cwd }))
    .stdout;
}

// playwright-cli can report scenario failures in stdout even on exit code zero.
export async function runCheck(
  file: string,
  session: string,
  { cwd = process.cwd(), expected }: { cwd?: string; expected?: string } = {},
) {
  const script = await bundleCheck(file);
  const output = await playwright(session, cwd, "run-code", script);
  const result = output.split("### Ran")[0].trimEnd();
  if (
    !result.startsWith("### Result\n") ||
    (expected !== undefined &&
      result !== "### Result\n" + JSON.stringify(expected))
  )
    throw Error(file + ": " + result);
  return result;
}

if (import.meta.main) {
  const [argument, session] = process.argv.slice(2);
  if (!argument) {
    console.log(scenarios.join("\n"));
    process.exit(0);
  }
  if (
    !session ||
    (!scenarios.includes(argument) && !argument.endsWith(".ts"))
  ) {
    console.error(
      "Usage: node web/browser/run.ts <scenario-or-check.ts> <playwright-session>",
    );
    console.error("Scenarios: " + scenarios.join(", "));
    process.exit(1);
  }
  const file = scenarios.includes(argument) ? scenarioFile(argument) : argument;
  console.log(await runCheck(file, session));
}
