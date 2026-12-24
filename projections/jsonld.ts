import type { InvestigationEvent, Assertion } from "../domain/events.ts";
import { snapshot } from "./validate-archive.ts";
import { format } from "./archive-schema.ts";
import { investigation, ref } from "../semantics.js";
import { partition } from "../domain/history.ts";
import { knowledge } from "../domain/knowledge.ts";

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
