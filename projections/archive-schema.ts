import { z } from "zod";
import { sourceLink } from "./graph.ts";
import { classifications } from "../domain/classifications.ts";
import { roleNames, checkStates } from "../domain/frames.ts";

// Both directions pass through the same allowlist. A file has no local case
// identity, links to other cases, original-file routes or scheduling authority.
// Browser CSP forbids dynamic code generation, including Zod’s capability probe.
z.config({ jitless: true });
const text = z.string().optional();
const url = text.transform((value) => sourceLink(value) ?? undefined);
const id = z.string().regex(/^(?:claim|(?:source-)?e\d+)$/u);
const assertion = {
  frame: z.string(),
  roles: z.record(z.string(), z.string()),
  missing: z.array(z.string()),
};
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
    "observation",
    "assertion",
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
  selector: z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("TextQuoteSelector"), exact: z.string() }),
      z.object({ type: z.literal("FragmentSelector"), value: z.string() }),
    ])
    .optional(),
  region: z.number().int().nonnegative().optional(),
  uncertainty: text,
  frame: assertion.frame.optional(),
  roles: assertion.roles.optional(),
  missing: assertion.missing.optional(),
  scopes: z.array(z.object({ title: z.string(), ...assertion })).optional(),
  role: z.enum(roleNames).optional(),
  material: z.boolean().optional(),
  resolves: z.array(id).optional(),
  checks: z
    .array(
      z.object({
        target: id,
        scope: z.number().int().optional(),
        role: z.enum(roleNames),
        status: z.enum(checkStates),
        reason: z.string(),
        value: text,
      }),
    )
    .optional(),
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
export const format = "armillary/local-investigation";
const failure = z.object({
  incidentId: z.uuid(),
  code: z.string(),
  stage: z.string(),
  recovery: z.string(),
  at: z.iso.datetime(),
});
export const file = z.object({
  failure: failure.optional(),
  failures: z.array(failure).optional(),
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
  tokens: z.number().int().nonnegative().optional(),
  budget: z.number().nonnegative().nullish(),
  uncertain: z.boolean().optional(),
  events: z.array(event).nonempty(),
});
