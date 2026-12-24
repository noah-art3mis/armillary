import { test } from "vitest";
import assert from "node:assert/strict";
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
