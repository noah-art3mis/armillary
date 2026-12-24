import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openCases } from "../../adapters/workspace.ts";
import { recorded } from "../../fixtures/airport.js";
import { createResearch } from "../../adapters/research/index.ts";

export async function setup(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), "local-airport-"));
  const app = openCases({ dir, ...options });
  t.onTestFinished(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { dir, app };
}

export function fake(turns, services = {}) {
  return {
    providers: { connect: async () => ({ ...recorded(turns), ...services }) },
    research: (options) => ({ ...createResearch(options), ...services }),
  };
}
export const input = {
  provider: "openrouter",
  text: "Did cargo flights stop?",
};
export const document = {
  name: "source.txt",
  type: "text/plain",
  data: Buffer.from("NB24 departed").toString("base64"),
};
