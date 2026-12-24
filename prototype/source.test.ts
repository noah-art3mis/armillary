import { test } from "vitest";
import assert from "node:assert/strict";
import { sourceGraph } from "./source.ts";
test("standalone sources preserve posts, links and images independently of the example", () => {
  const text = "A post <b>quoted</b> https://example.org/post/5";
  const [node] = sourceGraph(text, ["data:image/png;base64,AA=="])!["@graph"];
  assert.equal(node["schema:text"], text);
  assert.deepEqual(node["schema:url"], ["https://example.org/post/5"]);
  assert.ok(Array.isArray(node["schema:image"]));
  assert.equal(
    node["schema:image"][0]["schema:contentUrl"],
    "data:image/png;base64,AA==",
  );
  assert.deepEqual(
    sourceGraph("javascript:alert(1)", [])!["@graph"][0]["schema:url"],
    [],
  );
  assert.equal(sourceGraph("  ", []), null);
  assert.ok(sourceGraph("", ["data:image/png;base64,AA=="]));
});
test("custom sources carry user-supplied time, place and identifier", () => {
  const [root] = sourceGraph("Source", [], {
    date: "2024-09-10",
    place: "Ohio",
  })!["@graph"];
  assert.equal(root["schema:identifier"], "S1");
  assert.equal(root["schema:temporalCoverage"], "2024-09-10");
  assert.deepEqual(root["schema:spatialCoverage"], {
    "@type": "schema:Place",
    "schema:name": "Ohio",
  });
});
