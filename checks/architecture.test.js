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
  const inputs = await dependencies(entryPoints);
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

test("MCP dependencies stay confined to the benchmark harness", async () => {
  const entryPoints = globSync("**/*.{js,jsx}", {
    exclude: [
      "node_modules/**",
      "dist/**",
      "bench/**",
      "checks/**",
      "**/*.test.js",
      "**/*.browser.js",
    ],
  });
  const inputs = await dependencies(entryPoints);
  for (const [file, { imports }] of Object.entries(inputs))
    for (const { path } of imports)
      assert.ok(
        !path.startsWith("@modelcontextprotocol/"),
        file + " imports " + path,
      );
});

async function dependencies(entryPoints) {
  const {
    metafile: { inputs },
  } = await build({
    entryPoints,
    platform: "node",
    format: "esm",
    packages: "external",
    loader: { ".svg": "text" },
    bundle: true,
    write: false,
    outdir: "dist/check",
    metafile: true,
  });
  return inputs;
}
