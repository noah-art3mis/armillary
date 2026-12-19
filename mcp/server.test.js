import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { records } from "../prototype/session.js";

test("airport investigation survives a client restart with typed provenance", async (t) => {
  const home = mkdtempSync(tmpdir() + "/armillary-");
  async function connect() {
    const client = new Client({ name: "fixture", version: "1" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["mcp/server.js"],
        env: { HOME: home },
      }),
    );
    t.after(() => client.close());
    return client;
  }
  let client = await connect();
  const prompt = await client.getPrompt({ name: "investigate" });
  assert.match(prompt.messages[0].content.text, /record_passage/);
  assert.match(client.getInstructions(), /investigate/);
  const run = async (name, args, error = false) => {
    const r = await client.callTool({ name, arguments: args });
    assert.equal(!!r.isError, error, r.content[0].text);
    if (!error) return JSON.parse(r.content[0].text);
  };
  const source = records.claim.note;
  const { session } = await run("start_investigation", { source });
  const add = (name, args, error) => run(name, { session, ...args }, error);
  const claim = { id: "closure", quote: "the airport closed on 12 May" };
  await add("record_claim", { ...claim, quote: "all flights stopped" }, true);
  await add("record_claim", claim);
  await add("open_thread", {
    id: "ops",
    parent: "closure",
    question: records.claim.detail,
  });
  await add("record_search", {
    id: "lookup",
    parent: "ops",
    query: "airport closure 12 May",
    result: records.search.note,
  });
  const passage = {
    id: "bulletin",
    parent: "lookup",
    url: "https://example.org/bulletin",
    quote: records.bulletin.detail.slice(1, -1),
  };
  await add("record_passage", { ...passage, url: "javascript:alert(1)" }, true);
  await add("record_passage", passage);
  await add("record_passage", passage);
  await add("record_passage", { ...passage, quote: "changed" }, true);
  const assessment = {
    id: "denial",
    claim: "closure",
    premises: ["bulletin"],
    relation: "contextualizes",
    reason: records.bulletin.note,
  };
  await add("assess", { ...assessment, premises: ["lookup"] }, true);
  await add("assess", assessment);
  await add("set_thread", {
    id: "stop",
    thread: "ops",
    state: "closed",
    reason: records.archive.note,
  });
  await add(
    "open_thread",
    { id: "later", parent: "bulletin", question: "Cargo?" },
    true,
  );
  await add("pause", { id: "break" });
  await client.close();
  client = await connect();
  const report = {
    id: "report",
    claim: "closure",
    assessments: ["denial"],
    text: "Unresolved. The denial leaves operations unclear. Origin unknown.",
  };
  await add("write_report", report, true);
  await add("resume", { id: "continue" });
  await add("write_report", report);
  const state = await add("read_session", {});
  assert.equal(state.source, source);
  assert.equal(state.events.filter((e) => e.id === "bulletin").length, 1);
  assert.equal(state.events.find((e) => e.id === "denial").claim, "closure");
  assert.equal(state.events.at(-1).text, report.text);
});
