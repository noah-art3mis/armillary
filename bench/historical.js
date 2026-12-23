import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { localCredentials } from "../local/credentials.js";
import { join } from "node:path";
import { investigateHistorical } from "./averitec.js";
import { openCases } from "../adapters/workspace.js";
import { createProviders } from "../adapters/openrouter/index.js";

export async function runHistorical(app, rows, index, options) {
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
      "Usage: node bench/historical.js DEV.json INDEX NEW_DIRECTORY MODEL USD",
    );
  const env = await localCredentials(
    join(homedir(), ".config", "armillary"),
    process.env,
  );
  const apiKey = env.ARMILLARY_EXA_API_KEY?.trim();
  if (!apiKey || !env.ARMILLARY_OPENROUTER_API_KEY?.trim())
    throw Error("Missing provider configuration");
  const rows = JSON.parse(readFileSync(file, "utf8"));
  if (!rows[index]?.claim_date) throw Error("Missing dated claim");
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
