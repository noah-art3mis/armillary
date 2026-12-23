import { classifications } from "../../classifications.js";
import { partition, restoreHistory } from "../history.js";
import { resolveReferences } from "../references.js";
import { z } from "zod";
import { investigation, ref } from "../../semantics.js";
import { sourceLink } from "./events.js";

// Both directions pass through the same allowlist. A file has no local case
// identity, links to other cases, original-file routes or scheduling authority.
// Browser CSP forbids dynamic code generation, including Zod’s capability probe.
z.config({ jitless: true });
const text = z.string().optional();
const url = text.transform((value) => sourceLink(value) ?? undefined);
const id = z.string().regex(/^(?:claim|(?:source-)?e\d+)$/u);
const event = z.object({
  id,
  type: z.enum([
    "claim",
    "question",
    "lead",
    "note",
    "search",
    "source",
    "passage",
    "finding",
    "correction",
    "instruction",
    "message",
    "stop",
    "report",
    "gap",
    "execution",
  ]),
  title: z.string(),
  detail: text,
  parent: id.optional(),
  links: z.array(id).optional(),
  references: z.array(z.object({ label: z.string(), id })).optional(),
  actor: text,
  failure: z.literal("review").optional(),
  review: z
    .object({
      blocked: z.boolean(),
      draft: z.object({ classification: z.enum(classifications) }),
    })
    .optional(),
  duringRun: z.boolean().optional(),
  intent: z.enum(["question", "instruction", "correction"]).optional(),
  at: z.iso.datetime(),
  status: text,
  cost: z.number().nonnegative().optional(),
  query: text,
  url,
  publishedDate: text,
  dateWarning: text,
  excludedByDate: z.number().int().positive().optional(),
  results: z
    .array(
      z.object({
        title: text,
        text,
        url,
        publishedDate: text,
        dateWarning: text,
      }),
    )
    .optional(),
  stance: text,
  classification: z.enum(classifications).optional(),
  relation: z
    .enum(["supports", "contradicts", "context", "insufficient"])
    .optional(),
  origin: text,
  sourceGroup: z.number().int().positive().optional(),
  capturedAt: text,
  sha256: text,
  quote: text,
  locator: text,
  time: text,
  place: text,
  mime: text,
  pages: z.array(z.string()).optional(),
  pageText: text,
  regions: z
    .array(
      z.object({
        location: z.string(),
        text: z.string(),
        description: z.string(),
        uncertainty: z.string(),
      }),
    )
    .optional(),
});
const format = "armillary/local-investigation";
const file = z.object({
  format: z.literal(format),
  title: z.string(),
  provider: z.enum(["airport", "openrouter", "chatgpt"]),
  modelId: z.string().optional(),
  searchProvider: z.literal("exa").optional(),
  endPublishedDate: z.iso.datetime().optional(),
  status: z
    .enum(["running", "paused", "done", "failed", "incomplete"])
    .transform((status) => (status === "running" ? "paused" : status)),
  updatedAt: z.iso.datetime(),
  cost: z.number().nonnegative(),
  modelCost: z.number().nonnegative().optional(),
  incompleteReason: z
    .enum(["access", "tool", "review", "missing-report"])
    .optional(),
  usage: z
    .array(
      z.object({
        stage: z.enum(["investigate", "verify", "challenge", "fidelity"]),
        input: z.number().optional(),
        output: z.number().optional(),
        cacheRead: z.number().optional(),
        cacheWrite: z.number().optional(),
        tokens: z.number(),
        cost: z.number(),
        toolBytes: z.number().optional(),
        repeatedToolBytes: z.number().optional(),
      }),
    )
    .optional(),
  tokens: z.number().int().nonnegative().optional(),
  budget: z.number().nonnegative().nullish(),
  uncertain: z.boolean().optional(),
  events: z.array(event).nonempty(),
});

function snapshot(input) {
  const data = file.parse(input);
  const seen = new Map();
  for (const e of data.events) {
    const parent = seen.get(e.parent);
    const links = (e.links ?? []).map((key) => seen.get(key));
    if (seen.has(e.id) || links.some((link) => !link))
      throw Error("Invalid archive reference");
    if (e.references) {
      const expected = resolveReferences(data.events, e.title);
      if (
        (e.type !== "message" &&
          !(
            e.actor === "user" &&
            e.intent === e.type &&
            ["instruction", "correction"].includes(e.type)
          )) ||
        expected.length !== e.references.length ||
        e.references.some(
          ({ label, id }, i) =>
            !seen.has(id) ||
            expected[i].id !== id ||
            expected[i].label !== label,
        )
      )
        throw Error("Invalid message reference");
    }
    if (seen.size === 0) {
      if (e.type !== "claim" || e.id !== "claim" || e.parent)
        throw Error("Missing original claim");
    } else if (!parent || e.type === "claim") throw Error("Invalid thread");
    if (
      e.type === "passage" &&
      (parent.type !== "source" ||
        !e.quote?.trim() ||
        (e.pageText !== undefined &&
          (!parent.pages?.includes(e.pageText) ||
            !e.pageText.includes(e.quote))) ||
        ![parent.detail, ...(parent.pages ?? [])].some((body) =>
          body?.includes(e.quote),
        ))
    )
      throw Error("Quotation missing from saved source");
    if (
      e.type === "finding" &&
      (!e.relation ||
        !links.length ||
        links.some((link) => !["passage", "finding"].includes(link.type)))
    )
      throw Error("Invalid finding premises");
    if (
      e.type === "report" &&
      (!links.length ||
        links.some((link) => !["finding", "gap"].includes(link.type)))
    )
      throw Error("Invalid report references");
    seen.set(e.id, e);
  }
  return restoreHistory(data);
}

export function archive(state) {
  const groups = new Map();
  const events = state.events.map((e) => {
    if (e.type !== "source" || !e.fromCase) return e;
    if (!groups.has(e.fromCase)) groups.set(e.fromCase, groups.size + 1);
    return { ...e, sourceGroup: groups.get(e.fromCase) };
  });
  return JSON.stringify(snapshot({ ...state, events, format }), null, 2);
}

export function openArchive(value) {
  return { ...snapshot(JSON.parse(value)), id: "archive", readOnly: true };
}

export function graphJSON(state) {
  const data = snapshot({ ...state, format });
  const { graph, root, add, claim, assess } = investigation(data.title);
  const records = new Map();
  const { conversation } = partition(data.events);
  for (const e of data.events) {
    const parent = records.get(e.parent);
    if (e.type === "execution" || conversation.has(e.id)) {
      // Preserve the thread for replies to historical errors without exporting the error.
      records.set(e.id, parent);
      continue;
    }
    const links = (e.links ?? []).map((id) => records.get(id));
    function project() {
      switch (e.type) {
        case "claim":
          return claim(e.id, e.title, root);
        case "question":
          return add(e.id, ["schema:Question", "prov:Entity"], {
            "schema:text": e.title,
            "schema:about": ref(parent),
          });
        case "source":
          return add(e.id, ["schema:CreativeWork", "prov:Entity"], {
            "schema:url": e.url,
            "schema:text": e.detail,
            "schema:version": e.sha256,
            "arm:retrievedAt": e.capturedAt,
            "arm:discoveredVia": ref(parent),
          });
        case "passage":
          return add(e.id, ["schema:Quotation", "prov:Entity"], {
            "schema:text": e.quote,
            "arm:locator": e.locator,
            "prov:wasQuotedFrom": ref(parent),
          });
        case "finding":
          return assess(e.id, parent, links, e.relation, e.detail);
        case "report":
          return add(e.id, ["schema:ClaimReview", "prov:Entity"], {
            "schema:itemReviewed": ref(records.get("claim")),
            "schema:text": e.detail,
            "prov:wasDerivedFrom": links.map(ref),
          });
        default:
          return add(e.id, "prov:Activity", {
            "prov:used": ref(parent),
            "arm:query": e.query,
            "schema:url": e.url,
            "schema:description": e.detail,
          });
      }
    }
    const record = project();
    Object.assign(record, {
      "schema:name": e.title,
      "arm:action": e.type,
      "arm:recordedAt": e.at,
      "arm:state": e.status,
      "arm:stance": e.stance,
    });
    records.set(e.id, record);
  }
  return JSON.stringify(graph, null, 2);
}
