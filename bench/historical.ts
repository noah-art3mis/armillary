import { z } from "zod";
import type { Submission } from "../application/session.ts";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { localCredentials } from "../local/credentials.ts";
import { join } from "node:path";
import { investigateHistorical } from "./averitec.ts";
import { openCases } from "../adapters/workspace.ts";
import { createProviders } from "../adapters/openrouter/index.ts";

export async function runHistorical<T extends object>(
  app: {
    create(input: Submission): Promise<{ id: string }>;
    idle(id: string): T | Promise<T>;
  },
  rows: unknown[],
  index: number,
  options: Omit<Submission, "text" | "time" | "endPublishedDate">,
) {
  const { id } = await investigateHistorical(app, rows[index], options);
  return { ...(await app.idle(id)), benchmarkId: "averitec-" + index };
}
if (import.meta.main) {
  const [file, index, dir, modelId, amount] = process.argv.slice(2);
  const budget = Number(amount);
  if (
    !file ||
    !/^\d+$/.test(index) ||
    !dir ||
    !modelId ||
    !Number.isFinite(budget) ||
    budget <= 0
  )
    throw Error(
      "Usage: node bench/historical.ts DEV.json INDEX NEW_DIRECTORY MODEL USD",
    );
  const env = await localCredentials(
    join(homedir(), ".config", "armillary"),
    process.env,
  );
  const apiKey = env.ARMILLARY_EXA_API_KEY?.trim();
  if (!apiKey || !env.ARMILLARY_OPENROUTER_API_KEY?.trim())
    throw Error("Missing provider configuration");
  const rows = z
    .array(z.unknown())
    .parse(JSON.parse(readFileSync(file, "utf8")));
  const dated = z
    .object({ claim_date: z.string().min(1) })
    .safeParse(rows[Number(index)]);
  if (!dated.success) throw Error("Missing dated claim");
  mkdirSync(dir, { mode: 0o700 });
  const providers = await createProviders({ env });
  const app = openCases({ dir, providers, apiKey });
  try {
    const data = await runHistorical(app, rows, Number(index), {
      provider: "openrouter",
      modelId,
      budget,
    });
    writeFileSync(join(dir, "result.json"), JSON.stringify(data), {
      flag: "wx",
    });
    console.log(index, data.status, data.cost, data.uncertain);
  } finally {
    await app.close();
  }
}
