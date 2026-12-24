import { test } from "vitest";
import assert from "node:assert/strict";
import { globSync } from "node:fs";
import { compile } from "svelte/compiler";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";

// Inspect every internal module, including ones reached through shared helpers.
test("domain, projections and application stay independent of adapters", async () => {
  const layers: Record<string, string[]> = {
    domain: ["domain/"],
    projections: ["domain/", "projections/", "semantics.ts", "zod"],
    application: ["domain/", "projections/", "application/"],
  };
  const entryPoints = globSync(
    Object.keys(layers).map((layer) => layer + "/**/*.ts"),
  ).filter((path) => !/[.]test[.]ts$/.test(path));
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
  const entryPoints = globSync("**/*.{ts,svelte}", {
    exclude: [
      "node_modules/**",
      "dist/**",
      "bench/**",
      "checks/**",
      "**/*.test.ts",
      "**/*.browser.ts",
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

async function dependencies(entryPoints: string[]) {
  const { metafile } = await build({
    entryPoints,
    platform: "node",
    format: "esm",
    packages: "external",
    plugins: [
      {
        name: "svelte",
        setup(builder) {
          builder.onLoad({ filter: /[.]svelte$/ }, async ({ path }) => ({
            contents: compile(await readFile(path, "utf8"), { filename: path })
              .js.code,
          }));
        },
      },
    ],
    // Inspect the module graph without parsing Tailwind directives as plain CSS.
    external: ["*.css"],
    loader: { ".svg": "text" },
    bundle: true,
    write: false,
    outdir: "dist/check",
    entryNames: "[dir]/[name]-[hash]",
    metafile: true,
  });
  assert.ok(metafile);
  return metafile.inputs;
}
