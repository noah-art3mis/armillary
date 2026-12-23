import test from "node:test";
import assert from "node:assert/strict";
import { globSync } from "node:fs";
import { build } from "esbuild";

// Inspect every internal module, including ones reached through shared helpers.
test("domain, projections and application stay independent of adapters", async () => {
  const layers = {
    domain: ["domain/"],
    projections: [
      "domain/",
      "projections/",
      "classifications.js",
      "semantics.js",
      "zod",
    ],
    application: ["domain/", "projections/", "application/"],
  };
  const entryPoints = globSync(
    Object.keys(layers).map((layer) => layer + "/**/*.js"),
  ).filter((path) => !path.endsWith(".test.js"));
  const {
    metafile: { inputs },
  } = await build({
    entryPoints,
    platform: "node",
    format: "esm",
    packages: "external",
    bundle: true,
    write: false,
    outdir: "dist/check",
    metafile: true,
  });
  for (const layer of Object.keys(layers))
    assert.ok(
      entryPoints.some((p) => p.startsWith(layer + "/")),
      layer,
    );
  for (const [file, { imports }] of Object.entries(inputs)) {
    const allowed = layers[file.split("/")[0]] ?? layers.projections;
    for (const { path } of imports)
      assert.ok(
        allowed.some((prefix) =>
          prefix.endsWith("/") ? path.startsWith(prefix) : path === prefix,
        ),
        file + " imports " + path,
      );
  }
});
