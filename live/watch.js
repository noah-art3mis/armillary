import { snapshot } from "./inputs.js";
import { fork } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { feed } from "./feed.js";
const [plan, claim, output] = process.argv.slice(2);
const input = snapshot(plan, claim);
const { url, publish } = await feed(
  readFileSync(new URL("../dist/live.html", import.meta.url), "utf8"),
);
function emit(event) {
  const at = new Date().toISOString();
  publish({ ...event, at });
  console.log(
    at.slice(11, 19),
    event.type,
    JSON.stringify(event.text ?? event.report?.verdict ?? ""),
  );
  if (event.report)
    for (const fact of event.report.facts)
      console.log(
        JSON.stringify(fact.text),
        ...fact.citations.map((c) => JSON.stringify(c.url)),
      );
}
console.log(url);
emit({ type: "claim", text: input.claim });
const terminal = createInterface({
  input: process.stdin,
  output: process.stdout,
});
await terminal.question("Open the link and press Enter here to start. ");
terminal.close();
emit({ type: "start" });
const runner = fork(new URL("./run.js", import.meta.url), [
  "--watch",
  "-",
  output,
]);
runner.on("message", emit);
runner.send(input);
runner.on("exit", (code) => {
  if (code !== 0) emit({ type: "failed" });
  console.log("View", url);
});
