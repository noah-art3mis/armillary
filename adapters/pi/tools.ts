import type { Tool } from "@earendil-works/pi-ai";
import type { Port } from "../../application/investigator.ts";
import type { Reply } from "../../domain/events.ts";
import { descriptions, checksSchema, roleNames } from "../../domain/frames.ts";
import { classifications } from "../../domain/classifications.ts";
import type { ToolRegistration } from "@earendil-works/pi-durable";
const text = { type: "string", minLength: 1 };
const choice = (...values: string[]) => ({ type: "string", enum: values });
const links = { type: "array", items: text };
type Request = Parameters<ReturnType<Port["tools"]>>;
const operations: Record<Request[0], [string, object, object?]> = {
  classify: [
    "Classify a pending user message by its id before acting. A correction revises the original target.",
    { message: text, intent: choice("instruction", "question", "correction") },
  ],
  record: [
    "Root: claim. Question: scopes for submitted claims. Finding: relation, links to assertions or findings, optional checks or resolves. Gap: link question or assertion, role and material. Report: supply classification and a nonempty links array of finding or open gap IDs, even when detail includes citations. Omit all fields for other types.",
    {
      parent: text,
      type: choice(
        "question",
        "lead",
        "gap",
        "finding",
        "correction",
        "note",
        "report",
      ),
      title: text,
      detail: text,
    },
    {
      links,
      classification: choice(...classifications),
      stance: text,
      role: choice(...roleNames),
      material: { type: "boolean" },
      resolves: links,
      scopes: {
        ...descriptions,
        description:
          "Only on a question. Use verbatim role values from the submission. Use comparison for changes.",
      },
      checks: {
        ...checksSchema,
        description:
          "Only on a finding. Target an assertion or question ID with that missing role.",
      },
      relation: choice("supports", "contradicts", "context", "insufficient"),
    },
  ],
  search: [
    "Find documents for a question. Hits are leads.",
    { parent: text, purpose: text, query: text },
  ],
  read: [
    "Read a public HTTPS source. Use the citing source as parent when following a reference.",
    { parent: text, purpose: text, url: text },
  ],
  quote: [
    "Select exact saved text or a zero-based image region. Supply descriptive assertions together to avoid another turn. Omit unknown role values.",
    { parent: text, title: text, quote: text },
    { assertions: descriptions, region: { type: "integer" } },
  ],
  describe: [
    "Organize saved observations into assertions. Parent is an observation ID, links are additional observation IDs.",
    { parent: text, assertions: descriptions },
    { links },
  ],
  prior: [
    "Find relevant previous local cases. Supply caseId to inspect its index, and sourceId with caseId to copy a source for fresh quotation. Never reuse a verdict automatically.",
    { parent: text, purpose: text, query: text },
    { caseId: text, sourceId: text },
  ],
};

function toolReply(value: unknown, isError = false): Reply {
  return { isError, output: [{ type: "text", text: JSON.stringify(value) }] };
}
export function tools(port: Port) {
  const execute = port.tools(toolReply);
  return Object.entries(operations).map(
    ([name, [description, required, extra]]) =>
      ({
        name,
        description,
        parameters: {
          type: "object",
          properties: { ...required, ...extra },
          required: Object.keys(required),
          additionalProperties: false,
        },
        replay: "safe",
        execute: (args: unknown, api: { taskId: string | number }) =>
          execute(...([name, args, String(api.taskId)] as Request)),
      }) satisfies ToolRegistration,
  );
}

// Constrain generation while letting malformed calls reach the domain validator.
// Pi's generic schema error would bypass the saved diagnostic and repair IDs.
export function generationTool(tool: Tool): Tool {
  if (tool.name !== "record") return tool;
  return {
    ...tool,
    parameters: {
      ...tool.parameters,
      if: { properties: { type: { const: "report" } } },
      then: {
        required: ["links", "classification"],
        properties: { links: { type: "array", minItems: 1, items: text } },
      },
    },
  };
}
