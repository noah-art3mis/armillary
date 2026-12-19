import { describe } from "./decisions.js";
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
  const at = event.at ?? new Date().toISOString();
  publish({ ...event, at });
  console.log(
    at.slice(11, 19),
    event.type,
    JSON.stringify(
      event.type === "skill"
        ? describe(event)
        : (event.text ?? event.report?.verdict ?? ""),
    ),
  );
  if (event.report)
    for (const fact of event.report.facts)
      console.log(
        JSON.stringify(fact.text),
        ...fact.citations.map((c) => JSON.stringify(c.url)),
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
