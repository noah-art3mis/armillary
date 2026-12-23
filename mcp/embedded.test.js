import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { createArmillary } from "./application.js";
async function connect(t, dir, remote = true) {
  const server = createArmillary({ dir, remote });
  const client = new Client(
    { name: "host", version: "1" },
    {
      capabilities: {
        extensions: {
          "io.modelcontextprotocol/ui": { mimeTypes: [RESOURCE_MIME_TYPE] },
        },
      },
    },
  );
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  t.after(() => client.close());
  return client;
}
test("chat starts inline and only the app receives live graph data", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/inline-");
  const client = await connect(t, dir);
  const { tools } = await client.listTools();
  const find = (name) => tools.find((tool) => tool.name === name);
  const uri = find("start_investigation")._meta.ui.resourceUri;
  assert.equal(uri, find("open_graph")._meta.ui.resourceUri);
  assert.deepEqual(find("read_graph")._meta.ui.visibility, ["app"]);
  const {
    contents: [page],
  } = await client.readResource({ uri });
  assert.equal(page.mimeType, RESOURCE_MIME_TYPE);
  assert.match(page.text, /data-embedded/);
  assert.equal(/<textarea[^>]*\bautofocus\b/i.test(page.text), false);
  const session = crypto.randomUUID();
  const call = async (name, args = {}, c = client) => {
    const result = await c.callTool({ name, arguments: { session, ...args } });
    assert.ok(!result.isError, result.content[0]?.text);
    assert.doesNotMatch(JSON.stringify(result), /127\.0\.0\.1|\/tmp\/inline-/);
    return result;
  };
  const start = await call("start_investigation", {
    source: "Airport closed",
    view: "browser",
  });
  assert.equal(start.structuredContent.session, session);
  const snapshot = async (after) =>
    (await call("read_graph", { after })).structuredContent;
  const first = await snapshot(0);
  assert.equal(first.events[0].text, "Airport closed");
  const next = snapshot(first.cursor);
  const writer = await connect(t, dir);
  await call("record_claim", { id: "claim", quote: "Airport closed" }, writer);
  await call(
    "open_thread",
    { id: "ops", parent: "claim", question: "Is the airport open?" },
    writer,
  );
  await call(
    "record_search",
    {
      id: "find",
      parent: "ops",
      query: "airport closures",
      result: "No matches",
    },
    writer,
  );
  assert.deepEqual(
    (await next).events.map((e) => e.text),
    ["airport closures"],
  );
  const bad = await client.callTool({
    name: "read_graph",
    arguments: { session: crypto.randomUUID(), after: 0 },
  });
  assert.ok(bad.isError);
});

test("a capable local host stays inside chat and has a text fallback on reopen", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/inline-");
  const client = await connect(t, dir, false);
  const session = crypto.randomUUID();
  const tool = async (name, args = {}) =>
    client.callTool({ name, arguments: { session, ...args } });
  const start = await tool("start_investigation", {
    source: "Airport closed",
    view: "link",
  });
  assert.ok(start.structuredContent?.embedded);
  assert.ok(!start.structuredContent.url);
  assert.match(client.getInstructions(), /start_investigation/);
  const prompt = await client.getPrompt({
    name: "investigate",
    arguments: { source: "Airport closed" },
  });
  assert.match(
    prompt.messages[0].content.text,
    /session ID only for a local browser/,
  );
  const reopen = await tool("open_graph", { view: "link" });
  assert.match(reopen.content[0].text, /Airport closed/);
  assert.equal(reopen.structuredContent.restored, true);
});
test("corrupt records cannot expose stored data in MCP tool errors", async (t) => {
  const { DatabaseSync } = await import("node:sqlite");
  const dir = mkdtempSync(tmpdir() + "/inline-");
  const client = await connect(t, dir);
  const db = new DatabaseSync(dir + "/sessions.sqlite");
  const session = crypto.randomUUID();
  db.prepare("INSERT INTO cases VALUES(?,?)").run(session, "PRIVATE_MARKER");
  db.close();
  for (const [name, args] of [
    ["read_session", {}],
    ["read_graph", { after: 0 }],
    ["open_graph", {}],
  ]) {
    const reply = await client.callTool({
      name,
      arguments: { session, ...args },
    });
    assert.equal(reply.isError, true);
    assert.doesNotMatch(JSON.stringify(reply), /PRIVATE_MARKER/);
  }
});
