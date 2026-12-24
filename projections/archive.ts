import type { InvestigationEvent, Assertion } from "../domain/events.ts";
import { classifications } from "../domain/classifications.ts";
import { partition, restoreHistory } from "../domain/history.ts";
import {
  checkStates,
  roleNames,
  describe,
  scopeStatements,
  validateAssertion,
  validateAssessment,
} from "../domain/frames.ts";
import { knowledge } from "../domain/knowledge.ts";
import { resolveReferences } from "../domain/references.ts";
import { z } from "zod";
import { investigation, ref } from "../semantics.js";
import { sourceLink } from "./graph.ts";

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
const format = "armillary/local-investigation";
const failure = z.object({
  incidentId: z.uuid(),
  code: z.string(),
  stage: z.string(),
  recovery: z.string(),
  at: z.iso.datetime(),
});
const file = z.object({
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

type Archived = z.infer<typeof event>;
function verifyObservation(e: Archived, parent: Archived) {
  if (parent.type !== "source" || !e.quote?.trim())
    throw Error("Invalid observation");
  if (e.type === "observation" && e.selector?.type === "FragmentSelector") {
    const region = parent.regions?.[e.region!];
    if (
      !region ||
      region.location !== e.selector.value ||
      ![region.text, region.description].some((part) =>
        part.includes(e.quote!),
      ) ||
      region.uncertainty !== e.uncertainty
    )
      throw Error("Invalid region in saved source");
    return;
  }
  if (
    e.region !== undefined ||
    (e.type === "observation" && parent.regions) ||
    (e.type === "observation" &&
      (e.selector?.type !== "TextQuoteSelector" ||
        e.selector.exact !== e.quote)) ||
    (e.pageText !== undefined &&
      (!parent.pages?.includes(e.pageText) ||
        !e.pageText.includes(e.quote!))) ||
    ![parent.detail, ...(parent.pages ?? [])].some((body) =>
      body?.includes(e.quote!),
    )
  )
    throw Error("Quotation missing from saved source");
}

function snapshot(input: unknown) {
  const data = file.parse(input);
  const seen = new Map<string | undefined, Archived>();

  for (const e of data.events) {
    const parent = seen.get(e.parent);
    const links = (e.links ?? []).map((key) => seen.get(key)!);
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
    if (["observation", "passage"].includes(e.type))
      verifyObservation(e, parent!);
    if (e.scopes) {
      if (e.type !== "question") throw Error("Invalid scope");
      for (const scope of e.scopes) validateAssertion(scope);
      const original = scopeStatements(e.scopes, data.events[0].title);
      if (
        original.some(
          (s, i) =>
            s.frame !== e.scopes![i].frame ||
            s.missing.length !== e.scopes![i].missing.length ||
            Object.keys(s.roles).length !==
              Object.keys(e.scopes![i].roles).length,
        )
      )
        throw Error("Invalid scope: role must come from the submission");
    }
    if (e.type === "assertion") {
      if (
        !links.length ||
        !e.links!.includes(e.parent!) ||
        links.some((link) => link.type !== "observation")
      )
        throw Error("Invalid assertion observations");
      validateAssertion(e as Assertion);
      describe([e as Assertion], links as InvestigationEvent<"observation">[]);
    }
    if (
      e.checks?.some(
        ({ target }) =>
          !["question", "assertion"].includes(seen.get(target)?.type ?? ""),
      )
    )
      throw Error("Invalid assessment target");
    if (e.resolves?.some((id) => seen.get(id)?.type !== "gap"))
      throw Error("Invalid gap reference");
    if (
      e.type === "finding" &&
      (!e.relation ||
        !links.length ||
        links.some(
          (link) => !["passage", "assertion", "finding"].includes(link.type),
        ))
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
  // Resolve historical rejections and stale dependencies before checking live decisions.
  const verified = restoreHistory({
    ...data,
    events: data.events as InvestigationEvent[],
  });
  const history = [];
  let structured = false;
  for (const e of partition(verified.events).investigation) {
    if (e.scopes || e.type === "assertion" || e.material !== undefined)
      structured = true;
    const inactive = ["stopped", "outdated"].includes(e.status ?? "");
    if (
      !inactive &&
      (e.role !== undefined ||
        e.material !== undefined ||
        e.checks ||
        e.resolves ||
        (e.type === "report" && structured))
    ) {
      validateAssessment(history, e);
    }

    history.push(e);
  }
  return verified;
}

export function archive(state: { events: InvestigationEvent[] }) {
  const groups = new Map<string, number>();
  const events = state.events.map((e) => {
    if (e.type !== "source" || !e.fromCase) return e;
    if (!groups.has(e.fromCase)) groups.set(e.fromCase, groups.size + 1);
    return { ...e, sourceGroup: groups.get(e.fromCase) };
  });
  return JSON.stringify(snapshot({ ...state, events, format }), null, 2);
}

export function openArchive(value: string) {
  return { ...snapshot(JSON.parse(value)), id: "archive", readOnly: true };
}

function semanticFields(item: Assertion) {
  return {
    "schema:text": item.title,
    "arm:frame": item.frame,
    "arm:missingRole": item.missing,
    ...Object.fromEntries(
      Object.entries(item.roles).map(([role, value]) => ["arm:" + role, value]),
    ),
  };
}

export function graphJSON(state: { events: InvestigationEvent[] }) {
  const data = snapshot({ ...state, format });
  const { graph, root, add, claim, assess } = investigation(data.title);
  graph["@context"] = Object.assign({}, graph["@context"], {
    oa: "http://www.w3.org/ns/oa#",
  });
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
            "arm:proposedAssertion": e.scopes?.map((scope, index) => ({
              ...semanticFields(scope),
              "arm:scopeIndex": index,
            })),
          });
        case "source":
          return add(e.id, ["schema:CreativeWork", "prov:Entity"], {
            "schema:url": e.url,
            "schema:text": e.detail,
            "schema:version": e.sha256,
            "arm:retrievedAt": e.capturedAt,
            "schema:datePublished": e.publishedDate,
            "arm:discoveredVia": ref(parent),
          });
        case "passage":
          return add(e.id, ["schema:Quotation", "prov:Entity"], {
            "schema:text": e.quote,
            "arm:locator": e.locator,
            "prov:wasQuotedFrom": ref(parent),
          });
        case "observation": {
          const selector = e.selector;
          const text = selector.type === "TextQuoteSelector";
          return add(
            e.id,
            ["arm:Observation", "oa:SpecificResource", "prov:Entity"],
            {
              "schema:text": e.quote,
              "arm:locator": e.locator,
              "oa:hasSource": ref(parent),
              "oa:hasSelector": text
                ? {
                    "@type": "oa:TextQuoteSelector",
                    "oa:exact": selector.exact,
                  }
                : {
                    "@type": "arm:RegionSelector",
                    "schema:description": selector.value,
                  },
              "arm:region": e.region,
              "arm:uncertainty": e.uncertainty,
              [text ? "prov:wasQuotedFrom" : "prov:wasDerivedFrom"]:
                ref(parent),
            },
          );
        }
        case "assertion":
          return add(e.id, ["arm:Assertion", "prov:Entity"], {
            ...semanticFields(e),
            "prov:wasDerivedFrom": links.map(ref),
          });
        case "gap":
          return add(e.id, ["arm:Gap", "prov:Entity"], {
            "schema:description": e.detail,
            "arm:target": ref(parent),
            "arm:missingRole": e.role,
            "arm:material": e.material,
            "schema:about": links.map(ref),
          });
        case "finding":
          return Object.assign(
            assess(e.id, parent, links, e.relation, e.detail),
            {
              "arm:role": e.role,
              "arm:resolves": e.resolves?.map((id) => ref(records.get(id))),
            },
          );
        case "report":
          return add(e.id, ["schema:ClaimReview", "prov:Entity"], {
            "schema:itemReviewed": ref(records.get("claim")),
            "arm:classification": e.classification,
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
    if (e.checks)
      record["arm:checks"] = e.checks.map((check) => ({
        "@type": "arm:RoleAssessment",
        "arm:target": ref(records.get(check.target)),
        "arm:scopeIndex": check.scope,
        "arm:role": check.role,
        "arm:state": check.status,
        "schema:value": check.value,
        "schema:description": check.reason,
      }));
    records.set(e.id, record);
  }
  const { entities, matches } = knowledge(data);
  for (const { role, label, assertions } of entities) {
    const mention = add(null, "arm:RoleValue", {
      "arm:role": role,
      "schema:name": label,
    });
    for (const id of assertions)
      (records.get(id)["schema:mentions"] ??= []).push(ref(mention));
  }
  for (const { left, right, kind } of matches) {
    add(null, "arm:SuggestedMatch", {
      "arm:relation": kind,
      "schema:about": [ref(records.get(left)), ref(records.get(right))],
    });
  }
  return JSON.stringify(graph, null, 2);
}
