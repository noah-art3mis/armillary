import { incident } from "../diagnostics.js";
import { reader } from "./reader.js";
import { formatStep } from "./terminal.js";
import { snapshot } from "./inputs.js";
import { fork } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { feed } from "./feed.js";
async function main() {
  const [plan, claim, output] = process.argv.slice(2);
  const input = snapshot(plan, claim);
  const locale = reader(null, input.plan.language, input.claim);
  const { url, publish } = await feed(
    readFileSync(new URL("../dist/live.html", import.meta.url), "utf8"),
  );
  function emit(event) {
    const at = event.at ?? new Date().toISOString();
    publish({ ...event, at, language: input.plan.language });
    console.log(
      formatStep(
        { ...event, at },
        process.stdout.isTTY,
        event.report?.language ?? locale.language,
      ),
    );
  }
  console.log(url);
  input.claimAt = new Date().toISOString();
  emit({ type: "claim", text: input.claim, at: input.claimAt });
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  await terminal.question("Open the link and press Enter here to start. ");
  terminal.close();
  let received = false;
  const runner = fork(new URL("./run.js", import.meta.url), [
    "--watch",
    "-",
    output,
  ]);
  runner.on("message", (event) => {
    if (event.archive) received = true;
    emit(event);
  });
  runner.send(input);
  runner.on("close", () => {
    if (!received) emit({ type: "failed" });
    console.log("View", url);
  });
}
await main().catch((error) => {
  incident("live_watch", error);
  process.exitCode = 1;
});
