import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { decisionFields, initial, transition } from "./decisions.js";
import { guidance } from "../mcp/guidance.js";
const server = new McpServer({ name: "armillary", version: "1.0.0" });
const state = initial();
server.registerTool(
  "advance",
  {
    description:
      "Record a thread decision and get the corresponding instructions. Only one active skill. Call sequentially.",
    inputSchema: decisionFields,
  },
  (args) => {
    transition(state, args);
    return { content: [{ type: "text", text: guidance(args) }] };
  },
);
await server.connect(new StdioServerTransport());
