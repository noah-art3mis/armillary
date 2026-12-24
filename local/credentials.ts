import { readFile } from "node:fs/promises";
import { join } from "node:path";
export async function localCredentials(
  directory: string,
  env: NodeJS.ProcessEnv,
) {
  async function key(name: string) {
    try {
      return (await readFile(join(directory, name), "utf8")).trim();
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }
  const [openrouter, exa] = await Promise.all([
    key("openrouter-key"),
    key("exa-key"),
  ]);
  if (openrouter === undefined && exa === undefined) return env;
  return {
    ...env,
    ARMILLARY_OPENROUTER_API_KEY: openrouter,
    ARMILLARY_EXA_API_KEY: exa,
  };
}
