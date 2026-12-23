import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { investigateHistorical } from "./averitec.js";
import { library } from "../local/library.js";
import { createProviders } from "../local/providers/index.js";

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
  if (!process.env.EXA_API_KEY || !process.env.OPENROUTER_API_KEY)
    throw Error("Missing provider configuration");
  const rows = JSON.parse(readFileSync(file, "utf8"));
  if (!rows[index]?.claim_date) throw Error("Missing dated claim");
  mkdirSync(dir, { mode: 0o700 });
  const providers = await createProviders({ dir, origin: "http://127.0.0.1" });
  const app = library({ dir, providers, apiKey: process.env.EXA_API_KEY });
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
