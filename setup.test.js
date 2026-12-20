import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

function sandbox(t, client) {
  const home = mkdtempSync(join(tmpdir(), "setup home "));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const config = join(home, "." + client);
  mkdirSync(config);
  const calls = join(home, "commands");
  const server = join(home, "servers");
  writeFileSync(server, "[]");
  for (const command of ["npm", client]) {
    writeFileSync(
      join(home, command),
      `#!/bin/sh
echo "${command} $*" >> "$HOME/commands"
if [ "$2" = list ] && [ "$PWD" != "/" ] && [ -f "$HOME/project" ]; then cat "$HOME/project"; exit 0; fi
if [ "$2" = list ]; then cat "$HOME/servers"; fi
if [ "$2" = add ]; then
  if [ "${command}" = codex ]; then
    echo '[{"name":"armillary","enabled":true,"transport":{"type":"stdio","command":"node","args":["'"$6"'"]}}]' > "$HOME/servers"
  else
    echo '{"mcpServers":{"armillary":{"type":"stdio","command":"node","args":["'"$8"'"]}}}' > "$HOME/.claude.json"
  fi
fi
`,
      { mode: 0o755 },
    );
  }
  function run() {
    return spawnSync(process.execPath, ["setup.js", client], {
      env: {
        HOME: home,
        CODEX_HOME: join(home, ".codex"),
        PATH: home + ":/usr/bin:/bin",
      },
      encoding: "utf8",
    });
  }
  return {
    run,
    calls,
    server,
    home,
    skill: join(config, "skills", "armillary"),
  };
}

for (const client of ["codex", "claude"]) {
  test(
    client + " builds and registers the checkout once across retries",
    (t) => {
      const { run, calls, skill } = sandbox(t, client);
      for (const result of [run(), run()])
        assert.equal(result.status, 0, result.stderr);
      const scope = client === "claude" ? "--scope user " : "";
      assert.deepEqual(
        readFileSync(calls, "utf8")
          .trim()
          .split("\n")
          .filter((line) => !line.includes("mcp list")),
        [
          "npm ci",
          "npm run build",
          client +
            " mcp add " +
            scope +
            "armillary -- node " +
            join(import.meta.dirname, "mcp/server.js"),
          "npm ci",
          "npm run build",
        ],
      );
      assert.equal(
        realpathSync(skill),
        join(import.meta.dirname, ".agents/skills/armillary"),
      );
    },
  );
}

test("a conflicting server blocks setup before any changes", (t) => {
  const { run, server } = sandbox(t, "codex");
  writeFileSync(
    server,
    '[{"name":"armillary","transport":{"command":"other"}}]',
  );
  assert.equal(run().status, 1);
  assert.match(readFileSync(server, "utf8"), /other/);
});

test("a personal skill blocks registration", (t) => {
  const { run, skill, calls } = sandbox(t, "claude");
  mkdirSync(skill, { recursive: true });
  writeFileSync(join(skill, "SKILL.md"), "personal");
  assert.equal(run().status, 1);
  assert.equal(readFileSync(join(skill, "SKILL.md"), "utf8"), "personal");
  assert.equal(existsSync(calls), false);
});

test("an unknown client cannot run commands", (t) => {
  const { run } = sandbox(t, "unknown");
  assert.match(run().stderr, /node setup.js/);
});

test("checkout or trusted home cannot mask missing or conflicting user settings", (t) => {
  const { run, server, home } = sandbox(t, "codex");
  writeFileSync(
    join(home, "project"),
    JSON.stringify([
      {
        name: "armillary",
        transport: {
          type: "stdio",
          command: "node",
          args: [join(import.meta.dirname, "mcp/server.js")],
        },
      },
    ]),
  );
  assert.equal(run().status, 0);
  assert.equal(JSON.parse(readFileSync(server))[0]?.name, "armillary");
  writeFileSync(
    server,
    '[{"name":"armillary","transport":{"command":"other"}}]',
  );
  assert.equal(run().status, 1);
  assert.match(readFileSync(server, "utf8"), /other/);
});
