import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { homedir } from "node:os";
import { createArmillary } from "./application.js";
process.umask(0o077);
const server = createArmillary({ dir: homedir() + "/.armillary" });
process.stdin.once("end", () => server.close());
await server.connect(new StdioServerTransport());
