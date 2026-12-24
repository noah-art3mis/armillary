import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { taskSchema } from "./access.ts";

const [tasks, collection, output, driver] = process.argv.slice(2);
const server = fileURLToPath(new URL("./server.ts", import.meta.url));
const save = (path: string, data: unknown) =>
  writeFileSync(path, JSON.stringify(data), { mode: 0o600, flag: "wx" });
const ids = new Set();
const skipped = [];
const cases = [];
for (const line of readFileSync(tasks, "utf8").trim().split("\n")) {
  const raw = z
    .object({ id: z.string(), country: z.string().nullable() })
    .loose()
    .parse(JSON.parse(line));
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
      const rows = z
        .array(taskSchema.extend({ mode: z.string() }).loose())
        .parse(JSON.parse(readFileSync(result, "utf8")));
      if (
        rows.length !== 1 ||
        rows[0].mode !== mode ||
        rows[0].id !== task.id ||
        rows[0].claim !== task.claim ||
        rows[0].before !== task.before ||
        rows[0].country !== task.country
      )
        throw Error("Unexpected prediction");
      predictions.push({
        ...rows[0],
        metrics: existsSync(metrics)
          ? JSON.parse(readFileSync(metrics, "utf8"))
          : { elapsedMs: performance.now() - start },
      });
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "signal" in error &&
        (error.signal === "SIGINT" || error.signal === "SIGTERM")
      )
        throw error;
      failures.push({
        id: task.id,
        mode,
        message: error instanceof Error ? error.message : String(error),
      });
      process.exitCode = 1;
    }
  }
}
save(resolve(output, "predictions.json"), predictions);

save(resolve(output, "failures.json"), failures);
