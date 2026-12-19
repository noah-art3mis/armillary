import test from "node:test";
import assert from "node:assert/strict";
import { project } from "./semantics.js";
import { caseGraph } from "./prototype/connections.js";

function index(graph) {
  const nodes = graph["@graph"];
  const ids = new Set(nodes.map((node) => node["@id"]));
  assert.equal(ids.size, nodes.length);
  for (const node of nodes)
    for (const value of Object.values(node).flat()) {
      if (value?.["@id"]) assert.ok(ids.has(value["@id"]));
    }
  return (id) => nodes.find((n) => n["schema:identifier"] === id);
}
const ref = (node) => ({ "@id": node["@id"] });
const events = [
  { action: "record_claim", id: "source", quote: "Closed" },
  { action: "open_thread", id: "q", parent: "source", question: "When?" },
  {
    action: "record_search",
    id: "s",
    parent: "q",
    query: "airport",
    result: "two hits",
  },
  ...["__proto__", "a:b"].map((id) => ({
    action: "record_passage",
    id,
    parent: "s",
    quote: id,
    url: "https://example.org/" + id,
    locator: "§2",
    version: "1",
    retrievedAt: "2026-05-12T08:32:00Z",
  })),
  { action: "link_citation", id: "link", from: "a:b", to: "__proto__" },
];
test("session provenance preserves references without turning attribution into quotation", () => {
  const session = { source: "Closed", events };
  const graph = project(session);
  assert.deepEqual(project(session), graph);
  const node = index(graph);
  assert.deepEqual(node("source")["schema:appearance"], { "@id": "_:source" });
  assert.deepEqual(node("q")["schema:about"], ref(node("source")));
  assert.deepEqual(node("s")["prov:used"], ref(node("q")));
  assert.deepEqual(node("a:b")["schema:citation"], [ref(node("__proto__"))]);
  assert.notDeepEqual(
    node("a:b")["prov:wasQuotedFrom"],
    ref(node("__proto__")),
  );
  assert.deepEqual(node("a:b")["arm:discoveredVia"], ref(node("s")));
  assert.ok(node("a:b")["prov:wasGeneratedBy"]);
});
test("one assessment groups all premises, preserving context and absent support", () => {
  for (const relation of [
    "supports",
    "contradicts",
    "insufficient",
    "contextualizes",
  ]) {
    const node = index(
      project({
        source: "Closed",
        events: [
          ...events,
          {
            action: "assess",
            id: "a",
            relation,
            premises: ["a:b", "__proto__"],
            claim: "source",
            reason: "because",
          },
        ],
      }),
    );
    const a = node("a");
    assert.deepEqual(a["prov:wasDerivedFrom"], [
      ref(node("a:b")),
      ref(node("__proto__")),
    ]);
    assert.deepEqual(
      a["mp:supports"],
      relation === "supports" ? ref(node("source")) : undefined,
    );
    assert.deepEqual(
      a["mp:challenges"],
      relation === "contradicts" ? ref(node("source")) : undefined,
    );
    assert.equal(a["schema:description"], "because");
    assert.equal(a["arm:relation"], relation);
  }
  assert.throws(() => project({ source: "x", events: [events[1]] }), /source/);
});
test("the debate is separate from later fact checking and the meaning of a pet", () => {
  const node = index(caseGraph);
  assert.ok(node("article")["@type"].includes("schema:ClaimReview"));
  assert.deepEqual(node("article")["schema:citation"], [ref(node("video"))]);
  assert.deepEqual(node("footage")["prov:used"], ref(node("article")));
  assert.deepEqual(node("video")["arm:discoveredVia"], ref(node("footage")));
  assert.deepEqual(node("lookup")["prov:used"], ref(node("question")));
  assert.deepEqual(node("police")["arm:discoveredVia"], ref(node("lookup")));
  assert.equal(node("debate")["schema:citation"], undefined);
  assert.doesNotMatch(node("main")["schema:text"], /baseless|Haitian/i);
  assert.match(node("debate")["schema:name"], /abridged/i);
  assert.deepEqual(node("main")["schema:hasPart"], [
    ref(node("dogs")),
    ref(node("cats")),
  ]);
  assert.deepEqual(node("dogs")["schema:appearance"], ref(node("debate")));
  assert.equal(node("reports")["arm:relation"], "insufficient");
  assert.deepEqual(
    node("location")["mp:challenges"],
    ref(node("springfieldVideo")),
  );
  assert.deepEqual(node("pet")["dsr:has_supertype"], ref(node("animal")));
});

test("saved conclusions retain their assessments, workflow actions and recorded time", () => {
  const node = index(
    project({
      source: "Closed",
      events: [
        ...events,
        {
          action: "assess",
          id: "a",
          relation: "insufficient",
          claim: "source",
          premises: ["a:b"],
          reason: "No records.",
        },
        {
          action: "set_thread",
          id: "end",
          thread: "q",
          state: "closed",
          reason: "No records.",
        },
        { action: "pause", id: "pause" },
        { action: "resume", id: "resume" },
        {
          action: "write_report",
          id: "r",
          claim: "source",
          assessments: ["a"],
          text: "Open",
          outcome: "unresolved",
          at: "2026-05-12T08:30:00Z",
        },
      ],
    }),
  );
  assert.deepEqual(node("end")["prov:used"], ref(node("q")));
  assert.equal(node("pause")["arm:action"], "pause");
  assert.equal(node("resume")["arm:action"], "resume");
  assert.deepEqual(node("r")["prov:wasDerivedFrom"], [ref(node("a"))]);
  assert.equal(node("r")["arm:outcome"], "unresolved");
  assert.equal(node("r")["arm:recordedAt"], "2026-05-12T08:30:00Z");
});
