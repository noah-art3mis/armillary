import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";

export function toolText(input: unknown): string {
  const [content] = CallToolResultSchema.parse(input).content;
  if (content?.type !== "text") throw Error("Expected a text tool result");
  return content.text;
}
