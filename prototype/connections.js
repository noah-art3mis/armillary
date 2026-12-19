import { investigation, ref } from "../semantics.js";
import { records, relations } from "./session.js";

const { root, graph, add, claim, cite, assess } = investigation(
  records.debate.detail,
  "debate",
);
const main = claim("main", records.main.detail, root);
const dogs = claim("dogs", records.dogs.detail, root);
const cats = claim("cats", records.cats.detail, root);
main["schema:hasPart"] = [ref(dogs), ref(cats)];
const question = add("question", ["schema:Question", "prov:Entity"], {
  "schema:about": ref(dogs),
  "schema:text": records.question.detail,
});

function evidence(id, type) {
  return add(id, [type, "prov:Entity"], { "schema:text": records[id].detail });
}
const city = evidence("city", "schema:CreativeWork");
const police = evidence("police", "schema:CreativeWork");

const article = evidence("article", "schema:ClaimReview");
const video = evidence("video", "schema:VideoObject");
const cards = {
  debate: root,
  main,
  dogs,
  cats,
  question,
  city,
  police,
  article,
  video,
};
for (const [id, item] of Object.entries(records)) {
  if (item.kind === "Search")
    cards[id] = add(id, "prov:Activity", {
      "prov:used": ref(cards[item.parent]),
      "arm:query": item.detail,
      "schema:description": item.note,
    });
}
for (const [id, item] of Object.entries(records)) {
  if (records[item.parent]?.kind === "Search")
    cards[id]["arm:discoveredVia"] = ref(cards[item.parent]);
  cards[id]["schema:name"] = item.label;
  cards[id]["schema:alternateName"] = item.code;
  cards[id]["schema:spatialCoverage"] = {
    "@type": "schema:Place",
    "schema:name": item.place,
  };
  if (item.date !== "Unknown date")
    cards[id]["schema:temporalCoverage"] = item.date;
  if (item.url)
    cards[id]["schema:subjectOf"] = {
      "schema:url": item.url,
      "@type": "schema:CreativeWork",
    };
  if (item.cites) cite(cards[id], cards[item.cites]);
}
const location = add("springfieldVideo", "schema:Claim", {
  "schema:text": "The video shows Springfield.",
});
article["schema:itemReviewed"] = ref(location);
assess(
  "location",
  location,
  [article, video],
  "contradicts",
  records.video.note,
);
assess(
  "reports",
  dogs,
  [city, police],
  "insufficient",
  "Neither account substantiates the allegation.",
);
assess(
  "coverage",
  cats,
  [article],
  "contextualizes",
  "The article checks the location of the video.",
);
const animal = add("animal", "schema:DefinedTerm", { "schema:name": "Animal" });
const pet = add("pet", "schema:DefinedTerm", {
  "schema:name": "Pet",
  "dsr:has_supertype": ref(animal),
  "schema:description": "A pet is an animal kept for companionship.",
});
for (const node of [main, dogs, cats]) node["schema:mentions"] = ref(pet);
export const caseGraph = graph;
export function installConnections(selection, chip) {
  const dialog = document.getElementById("relations");
  const list = document.getElementById("relationships");
  const nodes = caseGraph["@graph"];
  const byId = new Map(nodes.map((n) => [n["@id"], n]));
  const resolve = (reference) => byId.get(reference["@id"]);
  const name = (node) =>
    node["schema:name"] ?? node["schema:text"] ?? node["arm:query"];
  const download = document.getElementById("download");
  download.href = URL.createObjectURL(
    new Blob([JSON.stringify(caseGraph, null, 2)], {
      type: "application/ld+json",
    }),
  );
  document.getElementById("close-relations").onclick = () => dialog.close();
  document.getElementById("connections").onclick = () => {
    const selected = cards[selection()];
    list.replaceChildren();
    for (const { predicate, to } of relations[selection()]) {
      const row = document.createElement("div");
      row.className = "relation";
      const link = chip(to);
      link.addEventListener("click", () => dialog.close(), { capture: true });
      row.append(predicate, link);
      list.append(row);
    }
    document.getElementById("relations-title").textContent =
      "Connections · " + name(selected);
    function line(tag, text) {
      const el = document.createElement(tag);
      el.textContent = text;
      list.append(el);
    }
    const sections = new Map();
    function addLine(section, text) {
      if (!sections.has(section)) sections.set(section, []);
      sections.get(section).push(text);
    }
    const related = new Set([selected]);

    for (const node of nodes) {
      for (const [predicate, section, label] of [
        ["schema:appearance", "Claim wording", "appears in"],
        ["schema:hasPart", "Claim wording", "includes"],
        ["schema:about", "Discovery", "asks about"],
        ["schema:citation", "Attribution", "cites"],
        ["prov:used", "Discovery", "triggered by"],
        ["arm:discoveredVia", "Discovery", "returned by"],
        ["prov:wasGeneratedBy", "Discovery", "recorded by"],
      ]) {
        for (const link of [node[predicate] ?? []].flat()) {
          const other = resolve(link);
          if (related.has(node) || related.has(other))
            addLine(section, name(node) + " " + label + " " + name(other));
        }
      }
      if (node["arm:target"]) {
        const target = resolve(node["arm:target"]);
        const premises = node["prov:wasDerivedFrom"].map(resolve);
        if (target === selected || premises.includes(selected)) {
          addLine(
            "Assessment",
            premises.map(name).join(" + ") +
              " → " +
              (target["schema:text"] ?? name(target)) +
              " · " +
              node["arm:relation"] +
              " – " +
              node["schema:description"],
          );
        }
      }
    }
    if (selected["schema:mentions"]) {
      const term = resolve(selected["schema:mentions"]);
      addLine(
        "Word meanings",
        name(term) +
          " → " +
          name(resolve(term["dsr:has_supertype"])) +
          ". " +
          term["schema:description"],
      );
      addLine(
        "Word meanings",
        "These definitions explain the wording. They provide no evidence about the event.",
      );
    }
    for (const [section, lines] of sections) {
      line("h4", section);
      for (const text of lines) line("p", text);
    }
    dialog.showModal();
  };
}
