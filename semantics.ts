export type Reference = { "@id": string };
export type LinkedNode = Reference & {
  "@type": string | string[];
  "schema:citation"?: Reference[];
  [field: string]: unknown;
};
// Blank nodes keep identifiers local to an investigation, even for arbitrary event IDs.
const context = {
  schema: "https://schema.org/",
  prov: "http://www.w3.org/ns/prov#",
  mp: "http://purl.org/mp/",
  dsr: "http://nlp/resources/DefinitionSemanticRoles#",
  arm: "https://github.com/noah-art3mis/armillary#",
};
export const ref = (node: Reference) => ({ "@id": node["@id"] });

export function investigation(source: string, identifier?: string) {
  const root: LinkedNode = {
    "@id": "_:source",
    "@type": ["schema:CreativeWork", "prov:Entity"],
    "schema:text": source,
  };
  if (identifier) root["schema:identifier"] = identifier;
  const nodes = [root];
  const graph = { "@context": context, "@graph": nodes };
  function add(
    id: string | null,
    type: string | string[],
    fields: Record<string, unknown>,
  ) {
    const node: LinkedNode = {
      "@id": "_:n" + nodes.length,
      "@type": type,
      ...fields,
    };
    if (id !== null) node["schema:identifier"] = id;
    nodes.push(node);
    return node;
  }
  function claim(id: string, text: string, work: Reference) {
    return add(id, ["schema:Claim", "prov:Entity"], {
      "schema:text": text,
      "schema:appearance": ref(work),
    });
  }
  function cite(from: LinkedNode, to: Reference) {
    (from["schema:citation"] ??= []).push(ref(to));
  }
  // AIF-style joint inference: only the assessment bears on the conclusion.
  function assess(
    id: string,
    target: Reference,
    premises: Reference[],
    relation: string,
    reason?: string,
  ) {
    const node: LinkedNode = add(
      id,
      ["arm:Assessment", "mp:Statement", "prov:Entity"],
      {
        "arm:target": ref(target),
        "arm:relation": relation,
        "prov:wasDerivedFrom": premises.map(ref),
        "schema:description": reason,
      },
    );
    if (relation === "supports") node["mp:supports"] = ref(target);
    if (relation === "contradicts") node["mp:challenges"] = ref(target);
    return node;
  }
  return { graph, root, add, claim, cite, assess };
}
