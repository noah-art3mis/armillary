import { spawnSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  realpathSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, parse } from "node:path";

const root = import.meta.dirname;
const source = join(root, ".agents/skills/armillary");
const server = join(root, "mcp/server.js");

function run(command, args, capture = false) {
  const result = spawnSync(command, args, {
    // A project server can shadow the user registration in Codex.
    cwd: command === "codex" ? parse(root).root : root,
    env:
      command === "codex" && process.env.CODEX_HOME
        ? { ...process.env, CODEX_HOME: resolve(process.env.CODEX_HOME) }
        : process.env,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(command + " " + args.join(" ") + " failed.");
  return result.stdout;
}

function registered(client, config) {
  if (client === "codex") {
    return JSON.parse(run(client, ["mcp", "list", "--json"], true)).find(
      (entry) => entry.name === "armillary",
    );
  }
  const file = process.env.CLAUDE_CONFIG_DIR
    ? join(config, ".claude.json")
    : join(homedir(), ".claude.json");
  return (
    existsSync(file) &&
    JSON.parse(readFileSync(file, "utf8")).mcpServers?.armillary
  );
}

function setup(client) {
  if (process.argv.length !== 3 || !["codex", "claude"].includes(client))
    throw new Error("Usage: node setup.js codex|claude");
  const config =
    client === "codex"
      ? resolve(process.env.CODEX_HOME || join(homedir(), ".codex"))
      : resolve(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"));
  const skill = join(config, "skills", "armillary");
  const linked = lstatSync(skill, { throwIfNoEntry: false });
  if (linked && (!existsSync(skill) || realpathSync(skill) !== source))
    throw new Error(
      "An Armillary skill already exists at " + skill + ". See docs/setup.md.",
    );
  const current = registered(client, config);
  if (current) {
    const transport = client === "codex" ? current.transport : current;
    if (
      current.enabled === false ||
      transport?.type !== "stdio" ||
      transport.command !== "node" ||
      transport.args?.length !== 1 ||
      transport.args[0] !== server
    )
      throw new Error(
        "A different or disabled Armillary MCP server is already registered. See docs/setup.md.",
      );
  }
  run("npm", ["ci"]);
  run("npm", ["run", "build"]);
  if (!current) {
    const scope = client === "claude" ? ["--scope", "user"] : [];
    run(client, ["mcp", "add", ...scope, "armillary", "--", "node", server]);
  }
  if (!linked) {
    mkdirSync(dirname(skill), { recursive: true });
    symlinkSync(source, skill, "dir");
  }
  console.log(
    "Start a new chat and run " +
      (client === "codex" ? "$armillary" : "/armillary") +
      " with a claim or URL.",
  );
}

try {
  setup(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
