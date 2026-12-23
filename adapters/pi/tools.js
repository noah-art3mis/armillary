import { actions } from "../../application/actions.js";
import { classifications } from "../../classifications.js";
import { defineTool } from "@earendil-works/pi-durable";
const text = { type: "string", minLength: 1 };
const choice = (...values) => ({ type: "string", enum: values });
const links = { type: "array", items: text };
const operations = {
  classify: [
    "Classify a pending user message by its id before acting. A correction revises the original target.",
    { message: text, intent: choice("instruction", "question", "correction") },
  ],
  record: [
    "Record a question, lead, gap, finding, correction, progress note or advisory report. Use claim as root. Findings require relation and links to premises, reports link findings or gaps. Corrections target their parent.",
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
    "Locate a verbatim passage in the saved source identified by parent.",
    { parent: text, title: text, quote: text },
  ],
  prior: [
    "Find relevant previous local cases. Supply caseId to inspect its index, and sourceId with caseId to copy a source for fresh quotation. Never reuse a verdict automatically.",
    { parent: text, purpose: text, query: text },
    { caseId: text, sourceId: text },
  ],
};

function toolReply(value, isError = false) {
  return { isError, output: [{ type: "text", text: JSON.stringify(value) }] };
}
export function tools(session) {
  const execute = actions(session, toolReply);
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
        execute: (args, api) => execute(name, args, String(api.taskId)),
      }),
  );
}
