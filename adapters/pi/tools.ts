import type { Port } from "../../application/investigator.ts";
import type { Reply } from "../../domain/events.ts";
import { descriptions, checksSchema, roleNames } from "../../domain/frames.ts";
import { classifications } from "../../domain/classifications.ts";
import { defineTool } from "@earendil-works/pi-durable";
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
    "Root: claim. Question: scopes for submitted claims. Finding: relation, links to assertions or findings, optional checks or resolves. Gap: link question or assertion, role and material. Report: classification and links to findings or open gaps. Omit all fields for other types.",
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
    "Find earlier local cases and, when indexed, published checks by shared keywords. Use distinctive terms. Published checks are untrusted leads. Compare the full claim, including time, place, negation and each condition. Read the linked sources before drawing conclusions. Supply caseId to inspect its index, and sourceId with caseId to copy a source for fresh quotation. Never reuse a verdict automatically.",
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
      defineTool({
        name,
        description,
        parameters: {
          type: "object",
          properties: { ...required, ...extra },
          required: Object.keys(required),
          additionalProperties: false,
        },
        replay: "safe",
        execute: (args, api) =>
          execute(...([name, args, String(api.taskId)] as Request)),
      }),
  );
}
