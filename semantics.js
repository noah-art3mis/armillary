// Blank nodes keep identifiers local to an investigation, even for arbitrary event IDs.
const context = {
  schema: "https://schema.org/",
  prov: "http://www.w3.org/ns/prov#",
  mp: "http://purl.org/mp/",
  dsr: "http://nlp/resources/DefinitionSemanticRoles#",
  arm: "https://github.com/noah-art3mis/armillary#",
};
export const ref = (node) => ({ "@id": node["@id"] });

export function investigation(source, identifier) {
  const root = {
    "@id": "_:source",
    "@type": ["schema:CreativeWork", "prov:Entity"],
    "schema:text": source,
  };
  if (identifier) root["schema:identifier"] = identifier;
  const nodes = [root];
  const graph = { "@context": context, "@graph": nodes };
  function add(id, type, fields) {
    const node = { "@id": "_:n" + nodes.length, "@type": type, ...fields };
    if (id !== null) node["schema:identifier"] = id;
    nodes.push(node);
    return node;
  }
  function claim(id, text, work) {
    return add(id, ["schema:Claim", "prov:Entity"], {
      "schema:text": text,
      "schema:appearance": ref(work),
    });
  }
  function cite(from, to) {
    (from["schema:citation"] ??= []).push(ref(to));
  }
  // AIF-style joint inference: only the assessment bears on the conclusion.
  function assess(id, target, premises, relation, reason) {
    const node = add(id, ["arm:Assessment", "mp:Statement", "prov:Entity"], {
      "arm:target": ref(target),
      "arm:relation": relation,
      "prov:wasDerivedFrom": premises.map(ref),
      "schema:description": reason,
    });
    if (relation === "supports") node["mp:supports"] = ref(target);
    if (relation === "contradicts") node["mp:challenges"] = ref(target);
    return node;
  }
  return { graph, root, add, claim, cite, assess };
}

export function project({ source, events }) {
  if (typeof source !== "string" || !Array.isArray(events))
    throw Error("Expected a read_session result");
  const { graph, root, claim, cite, assess, add } = investigation(source);
  const byId = new Map();
  function get(id) {
    if (!byId.has(id)) throw Error("Unknown event: " + id);
    return byId.get(id);
  }
  function convert(e) {
    switch (e.action) {
      case "record_claim":
        return claim(e.id, e.quote, root);
      case "refine_claim":
        return add(e.id, ["schema:Claim", "prov:Entity"], {
          "schema:text": e.proposition,
          "schema:description": e.reason,
          "arm:refines": ref(get(e.parent)),
          "arm:promptedBy": ref(get(e.passage)),
        });
      case "advance":
        return add(e.id, "prov:Activity", {
          "prov:used": ref(get(e.thread)),
          "arm:event": e.event,
          "arm:decision": e.decision,
          "arm:trigger": e.trigger,
          "schema:description": e.reason,
          ...(e.previous && { "arm:previous": e.previous }),
          ...(e.citedBy && { "arm:citedBy": e.citedBy }),
          ...(e.scope && {
            "arm:scope": { "@type": "@json", "@value": e.scope },
          }),
        });
      case "open_thread":
        return add(e.id, ["schema:Question", "prov:Entity"], {
          "schema:text": e.question,
          "schema:about": ref(get(e.parent)),
        });
      case "record_search":
        return add(e.id, "prov:Activity", {
          "prov:used": ref(get(e.parent)),
          "arm:query": e.query,
          "arm:result": e.result,
        });
      case "record_passage": {
        const doc = add(null, ["schema:CreativeWork", "prov:Entity"], {
          "schema:url": e.url,
          "schema:version": e.version,
        });
        const retrieval = add(null, "prov:Activity", {
          "prov:used": ref(doc),
          "arm:retrievedAt": e.retrievedAt,
        });
        return add(e.id, ["schema:Quotation", "prov:Entity"], {
          "schema:text": e.quote,
          "arm:locator": e.locator,
          "prov:wasQuotedFrom": ref(doc),
          "prov:wasGeneratedBy": ref(retrieval),
          "arm:discoveredVia": ref(get(e.parent)),
        });
      }
      case "link_citation":
        cite(get(e.from), get(e.to));
        return add(e.id, "arm:Citation", {
          "arm:from": ref(get(e.from)),
          "arm:to": ref(get(e.to)),
        });
      case "assess":
        return assess(
          e.id,
          get(e.claim),
          e.premises.map(get),
          e.relation,
          e.reason,
        );
      case "write_report":
        return add(e.id, ["schema:ClaimReview", "prov:Entity"], {
          "schema:itemReviewed": ref(get(e.claim)),
          "arm:outcome": e.outcome,
          "schema:text": e.text,
          "prov:wasDerivedFrom": e.assessments.map((id) => ref(get(id))),
        });
      case "set_finding":
        return add(e.id, "prov:Activity", {
          "arm:target": ref(get(e.target)),
          "arm:state": e.state,
          "schema:description": e.reason,
          ...(e.replacement && { "arm:replacement": ref(get(e.replacement)) }),
        });
      case "set_thread":
        return add(e.id, "prov:Activity", {
          "prov:used": ref(get(e.thread)),
          "arm:state": e.state,
          "schema:description": e.reason,
        });
      case "pause":
      case "resume":
        return add(e.id, "prov:Activity", {});
      default:
        throw Error("Unknown investigation action: " + e.action);
    }
  }
  for (const e of events) {
    if (byId.has(e.id)) throw Error("Duplicate event: " + e.id);
    const node = convert(e);
    node["arm:action"] = e.action;
    if (e.at) node["arm:recordedAt"] = e.at;
    byId.set(e.id, node);
  }
  return graph;
}
