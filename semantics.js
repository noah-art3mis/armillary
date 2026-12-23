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
