import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const file of ["index.html", "replay.html", "local/app.js"]) {
  const output = readFileSync("dist/" + file, "utf8");
  assert.ok(
    output.includes("Svelte Contributors"),
    file + " lacks the Svelte notice",
  );
  if (file === "local/app.js") {
    assert.ok(
      output.includes("Hunter Johnston"),
      file + " lacks the Bits UI notice",
    );
  }
}
