import { safeMessage } from "../diagnostics.js";
// MCP's SDK converts an uncaught exception message into a tool result.
export function protect(handle) {
  return async (...args) => {
    try {
      return await handle(...args);
    } catch (error) {
      return {
        isError: true,
        content: [{ type: "text", text: safeMessage("mcp", error) }],
      };
    }
  };
}
