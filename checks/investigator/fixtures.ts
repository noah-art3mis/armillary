import type { TestContext } from "vitest";
import type { Connection, Research } from "../../application/session.ts";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openCases } from "../../adapters/workspace.ts";
import { recorded, type RecordedTurns } from "../../fixtures/airport.ts";
import { createResearch } from "../../adapters/research/index.ts";

type WorkspaceOptions = Omit<Parameters<typeof openCases>[0], "dir">;

export async function setup(t: TestContext, options: WorkspaceOptions = {}) {
  const dir = await mkdtemp(join(tmpdir(), "local-airport-"));
  const app = openCases({ dir, ...options });
  t.onTestFinished(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { dir, app };
}

type Services = Partial<Research> & Connection;
export function fake(
  turns: RecordedTurns,
  services: Services = {},
): Required<Pick<WorkspaceOptions, "providers" | "research">> {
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
