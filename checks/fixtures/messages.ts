import type { Message } from "@earendil-works/pi-ai";
import { z } from "zod";
import { present } from "./present.ts";

export type ToolResult = Extract<Message, { role: "toolResult" }>;

export function toolResult(message: Message | undefined) {
  return message?.role === "toolResult" ? message : undefined;
}

export function toolText(message: ToolResult) {
  const first = message.content[0];
  return first?.type === "text" ? first.text : undefined;
}

const toolOutput = z.looseObject({
  id: z.string().optional(),
  error: z.string().optional(),
  invalid: z
    .array(
      z.looseObject({ id: z.string(), type: z.string(), action: z.string() }),
    )
    .optional(),
  retryable: z.boolean().optional(),
  action: z.string().optional(),
  cases: z.array(z.unknown()).optional(),
  publishedChecks: z.array(z.unknown()).optional(),
  url: z.string().optional(),
  regions: z.array(z.looseObject({ text: z.string() })).optional(),
});

export function toolData(message: ToolResult) {
  return toolOutput.parse(JSON.parse(present(toolText(message))));
}
