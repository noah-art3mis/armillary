import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { taskSchema } from "./access.js";

const [tasks, collection, output, driver] = process.argv.slice(2);
const server = fileURLToPath(new URL("./server.js", import.meta.url));
const save = (path, data) =>
  writeFileSync(path, JSON.stringify(data), { mode: 0o600, flag: "wx" });
const ids = new Set();
const skipped = [];
const cases = [];
for (const line of readFileSync(tasks, "utf8").trim().split("\n")) {
  const raw = JSON.parse(line);
  if (ids.has(raw.id)) throw Error("Duplicate task");
  ids.add(raw.id);
  if (raw.country === null && /^averitec-\d+$/.test(raw.id)) {
    skipped.push(raw.id);
    continue;
  }
  cases.push(taskSchema.parse(raw));
}
mkdirSync(output, { mode: 0o700 });
save(resolve(output, "skipped.json"), skipped);
const predictions = [];
const failures = [];
for (const [i, task] of cases.entries()) {
  const file = resolve(output, task.id + ".json");
  save(file, task);
  // Alternate order, with a fresh host process and MCP server for each arm.
  for (const mode of i % 2 ? ["open", "closed"] : ["closed", "open"]) {
    const result = resolve(output, task.id + "-" + mode + ".json");
    const args = [process.execPath, server, mode, file, result];
    if (mode === "open") args.push(resolve(collection));
    try {
      const metrics = result + ".metrics";
      const start = performance.now();
      execFileSync(resolve(driver), args, {
        stdio: "inherit",
        env: { ...process.env, ARMILLARY_METRICS: metrics },
      });
      const rows = JSON.parse(readFileSync(result, "utf8"));
      if (
        rows.length !== 1 ||
        rows[0].mode !== mode ||
        Object.entries(task).some(([key, value]) => rows[0][key] !== value)
      )
        throw Error("Unexpected prediction");
      predictions.push({
        ...rows[0],
        metrics: existsSync(metrics)
          ? JSON.parse(readFileSync(metrics, "utf8"))
          : { elapsedMs: performance.now() - start },
      });
    } catch (error) {
      if (error.signal === "SIGINT" || error.signal === "SIGTERM") throw error;
      failures.push({ id: task.id, mode, message: error.message });
      process.exitCode = 1;
    }
  }
}
save(resolve(output, "predictions.json"), predictions);

save(resolve(output, "failures.json"), failures);
