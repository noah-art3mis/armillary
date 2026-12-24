import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";

// playwright-cli reports scenario failures in stdout even on exit code zero.
export async function browserSession(
  dir,
  url,
  name,
  { file, code, expected = "passed" } = {},
) {
  const session = "armillary-" + process.pid + "-" + name;
  const run = async (command, args) =>
    (await promisify(execFile)(command, args, { cwd: dir })).stdout;
  const cli = (...args) => run("playwright-cli", ["-s=" + session, ...args]);
  try {
    await cli("open", url);
    const script =
      code ?? (await readFile(file, "utf8")).trim().replace(/;$/, "");
    const output = await cli("run-code", script);
    if (!output.startsWith("### Result\n" + JSON.stringify(expected)))
      throw Error(name + ": " + output.split("### Ran")[0]);
    console.log(name + " passed");
  } finally {
    await cli("close").catch(() => {});
  }
}
