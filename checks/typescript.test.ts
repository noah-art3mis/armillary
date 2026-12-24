import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import ts from "typescript";
import { test } from "vitest";
import assert from "node:assert/strict";

test("all tracked client, server, check and build sources belong to a strict TypeScript project", () => {
  const sources = execFileSync("git", ["ls-files", "-z"], {
    encoding: "utf8",
  }).split("\0");
  assert.deepEqual(
    sources.filter((name) => /\.[cm]?jsx?$/.test(name)),
    [],
  );
  const covered = new Set<string>();
  for (const name of ["tsconfig.json", "tsconfig.server.json"]) {
    const path = resolve(name);
    const config = ts.readConfigFile(path, ts.sys.readFile);
    assert.equal(config.error, undefined);
    const project = ts.parseJsonConfigFileContent(
      config.config,
      ts.sys,
      process.cwd(),
      {},
      path,
      undefined,
      [
        {
          extension: ".svelte",
          isMixedContent: true,
          scriptKind: ts.ScriptKind.Deferred,
        },
      ],
    );
    assert.deepEqual(
      project.errors.map((error) => error.messageText),
      [],
    );
    assert.equal(project.options.strict, true);
    assert.ok(!project.options.allowJs);
    for (const file of project.fileNames) covered.add(resolve(file));
  }
  assert.deepEqual(
    sources.filter(
      (name) =>
        /\.(?:[cm]?tsx?|svelte)$/.test(name) && !covered.has(resolve(name)),
    ),
    [],
  );
});

test("the browser runner lists scenarios without opening a session", () => {
  const list = execFileSync(process.execPath, ["web/browser/run.ts"], {
    encoding: "utf8",
  });
  assert.match(list, /saved-library/);
});
