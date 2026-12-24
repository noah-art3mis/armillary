import type { LinkedNode } from "./semantics.ts";
import { test } from "vitest";
import assert from "node:assert/strict";
import { caseGraph } from "./prototype/connections.ts";

function index(graph: typeof caseGraph) {
  const nodes = graph["@graph"];
  const ids = new Set(nodes.map((node) => node["@id"]));
  assert.equal(ids.size, nodes.length);
  for (const node of nodes)
    for (const value of Object.values(node).flat()) {
      if (value && typeof value === "object" && "@id" in value) {
        assert.equal(typeof value["@id"], "string");
        assert.ok(typeof value["@id"] === "string" && ids.has(value["@id"]));
      }
    }
  return (id: string) => {
    const node = nodes.find((entry) => entry["schema:identifier"] === id);
    assert.ok(node, id);
    return node;
  };
}
const ref = (node: LinkedNode) => ({ "@id": node["@id"] });
test("the debate is separate from later fact checking and the meaning of a pet", () => {
  const node = index(caseGraph);
  assert.ok(node("article")["@type"].includes("schema:ClaimReview"));
  assert.deepEqual(node("article")["schema:citation"], [ref(node("video"))]);
  assert.deepEqual(node("footage")["prov:used"], ref(node("article")));
  assert.deepEqual(node("video")["arm:discoveredVia"], ref(node("footage")));
  assert.deepEqual(node("lookup")["prov:used"], ref(node("question")));
  assert.deepEqual(node("police")["arm:discoveredVia"], ref(node("lookup")));
  assert.equal(node("debate")["schema:citation"], undefined);
  const claim = node("main")["schema:text"];
  assert.ok(typeof claim === "string");
  assert.doesNotMatch(claim, /baseless|Haitian/i);
  const debate = node("debate")["schema:name"];
  assert.ok(typeof debate === "string");
  assert.match(debate, /abridged/i);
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
