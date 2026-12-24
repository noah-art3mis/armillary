import { start } from "./server.ts";
const server = await start({ dir: process.env.ARMILLARY_DATA_DIR! });
console.log("Armillary listening for " + server.origin);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close());
