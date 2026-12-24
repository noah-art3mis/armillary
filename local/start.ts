import { localCredentials } from "./credentials.ts";
import { homedir } from "node:os";
import { join } from "node:path";
import { serve } from "./http.ts";
const collectionDir = join(homedir(), ".armillary");
const server = await serve({
  container: process.argv.includes("--container"),
  dir: join(collectionDir, "local"),
  collectionDir,
  env: await localCredentials(
    join(homedir(), ".config", "armillary"),
    process.env,
  ),
});
console.log("Open Armillary at " + server.origin);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close());
