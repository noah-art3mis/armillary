import { present } from "./present.ts";
import { z } from "zod";
import type { Port } from "../../application/investigator.ts";
import { tools } from "../../adapters/pi/tools.ts";

const textReply = z.object({
  output: z.tuple([z.object({ type: z.literal("text"), text: z.string() })]),
});
const assertion = z.looseObject({
  id: z.string().optional(),
  links: z.array(z.string()).optional(),
  frame: z.string(),
  roles: z.record(z.string(), z.string()),
  missing: z.array(z.string()),
});
export const replySchema = z.looseObject({
  type: z.string().optional(),
  error: z.string().optional(),
  id: z.string().optional(),
  assertions: z.array(assertion).optional(),
  scopes: z.array(assertion).optional(),
  quote: z.string().optional(),
  uncertainty: z.string().optional(),
  selector: z.object({ type: z.string() }).passthrough().optional(),
  classification: z.string().optional(),
  review: z.object({ blocked: z.boolean() }).passthrough().optional(),
});

// These checks deliberately exercise the tool callback with some inputs that
// would be rejected by Pi's outer schema. The callback only uses the task ID.
export function toolCalls(port: Port) {
  const byName = new Map(tools(port).map((tool) => [tool.name, tool]));
  let nextTaskId = 0;
  return async function call(
    name: string,
    args: object,
    taskId = ++nextTaskId,
  ) {
    const tool = present(byName.get(name));
    const result = await tool.execute(args, { taskId });
    const data: unknown = JSON.parse(textReply.parse(result).output[0].text);
    return data;
  };
}
