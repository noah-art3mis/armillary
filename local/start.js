import { homedir } from "node:os";
import { join } from "node:path";
import { serve } from "./http.js";
const server = await serve({ dir: join(homedir(), ".armillary", "local") });
console.log("Open Armillary at " + server.origin);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close());
