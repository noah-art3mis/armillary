import { localCredentials } from "./credentials.js";
import { homedir } from "node:os";
import { join } from "node:path";
import { serve } from "./http.js";
const collectionDir = join(homedir(), ".armillary");
const server = await serve({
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
