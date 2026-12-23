import { digest } from "./documents.js";
import { mkdtempSync, writeFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { archive, loadArchive } from "./archive.js";
test("one agent can switch leads, abandon, revisit, and replay actual tool outcomes", async (t) => {
  const dir = mkdtempSync("/tmp/armillary-skills-");
  const client = new Client({ name: "fixture", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["live/skills.js", "fr-CA", dir],
    }),
  );
  t.after(() => client.close());
  const tools = await client.listTools();
  for (const name of ["read_document", "follow_link"])
    assert.ok(tools.tools.some((t) => t.name === name));
  const events = [],
    at = new Date().toISOString();
  async function step(
    event,
    thread,
    decision,
    trigger,
    previous,
    fail = false,
  ) {
    const args = {
      event,
      thread,
      decision,
      trigger,
      previous,
      reason: "Check the airport record",
    };
    if (event === "submitted") {
      assert.ok(
        (await client.callTool({ name: "advance", arguments: args })).isError,
      );
      args.scope = {
        restatement: "Aéroport fermé",
        time: null,
        place: null,
        claims: ["Aéroport fermé"],
      };
    }
    const r = await client.callTool({ name: "advance", arguments: args });
    assert.equal(!!r.isError, fail, r.content[0].text);
    if (fail) return;
    assert.match(r.content[0].text, /fr-CA/);
    assert.doesNotMatch(r.content[0].text, /in the source language/);
    events.push({ type: "skill", at, ...args });
    return r.content[0].text;
  }
  const link = "https://example.org/correction";
  const first = await step("submitted", "flights", "open", "claim", null);
  writeFileSync(dir + "/documents/" + digest(link) + ".json", "PRIVATE_MARKER");
  const corrupt = await client.callTool({
    name: "read_document",
    arguments: { url: link },
  });
  assert.equal(corrupt.isError, true);
  assert.doesNotMatch(JSON.stringify(corrupt), /PRIVATE_MARKER/);
  assert.match(first, /decompose/);
  assert.doesNotMatch(first, /frame timestamp/);
  await step("ready", "flights", "continue", "claim", "skip", true);
  await step("citation", "copy", "switch", link, "bad switch", true);
  assert.match(
    await step("citation", "copy", "open", link, "Found correction"),
    /follow-citations/,
  );
  await step("blocked", "copy", "continue", link, "Paywall");
  await step("media", "copy", "continue", link, "Found broadcast");
  await step("leave", "copy", "abandon", link, "Footage unavailable");
  await step("lead", "copy", "switch", link, null, true);
  await step("lead", "flights", "switch", "claim", null);
  await step("leave", "flights", "defer", "claim", "Await timetable");
  await step("lead", "copy", "reopen", link, null);
  await step("alternative", "copy", "continue", link, "Check original");
  const audit = await step(
    "draft",
    "copy",
    "continue",
    "claim",
    "Counterexample",
  );
  assert.match(audit, /propositions/);
  assert.doesNotMatch(audit, /refine_claim/);
  await step("ready", "copy", "continue", "claim", "Reviewed");
  await step("finish", "copy", "continue", "claim", "Unresolved");
  const saved = archive({
    events: [
      { type: "claim", at, text: "Airport closed" },
      { type: "start", at },
      ...events,
      { type: "failed", at },
    ],
    plan: { model: "fixture", strategy: "primary-first", evidence: "live-web" },
    report: null,
    metrics: { status: "failed", toolCalls: 0 },
  });
  assert.deepEqual(loadArchive(saved), saved);
  assert.ok(saved.graph.nodes.some((n) => n.url === link));
  assert.ok(
    saved.graph.nodes.some(
      (n) => n.type === "skill" && n.text.includes("Footage unavailable"),
    ),
  );
  assert.equal(saved.metrics.activations[0].webCalls, 0);
  assert.equal(saved.metrics.activations[0].elapsedMs, 0);
});
test("links between documents require attribution and are distinct from research steps", () => {
  const at = new Date().toISOString(),
    url = "https://example.org/article",
    video = "https://example.org/clip";
  const step = {
    type: "skill",
    at,
    event: "submitted",
    thread: "airport",
    decision: "open",
    trigger: "claim",
    reason: "check",
    previous: null,
  };
  const next = {
    ...step,
    decision: "continue",
    event: "fact_check",
    trigger: url,
    previous: "Found a check",
  };
  const input = {
    plan: { model: "fixture", strategy: "primary-first", evidence: "live-web" },
    events: [
      { type: "claim", at, text: "Airport closed" },
      { type: "start", at },
      step,
      next,
      { ...next, event: "media", trigger: video, citedBy: url },
      { ...next, event: "blocked", trigger: video },
      { type: "failed", at },
    ],
    report: null,
    metrics: { status: "failed", toolCalls: 0 },
  };
  const saved = archive(input);
  const docs = saved.graph.nodes.filter((n) => n.url);
  assert.equal(docs.length, 2);
  assert.deepEqual(docs[0].skills, ["follow-citations"]);
  assert.deepEqual(docs[1].skills, ["verify-media", "recover-source"]);
  assert.equal(docs[0].type, "fact_check");
  assert.deepEqual(
    saved.graph.edges.filter((e) => e.type === "cites"),
    [{ from: docs[0].id, to: docs[1].id, type: "cites" }],
  );
  input.events[4].citedBy = "https://example.org/missing";
  assert.throws(() => archive(input));
});
test("the workbench shows the outcome on the skill which produced it and hides future data", async () => {
  const { presentation } = await import("./layout.js");
  const { graphData } = await import("./archive.js");
  const at = new Date().toISOString(),
    history = [
      { type: "claim", text: "<b>Airport</b>", at },
      { type: "start", at },
      {
        type: "skill",
        event: "submitted",
        decision: "open",
        trigger: "claim",
        thread: "closure",
        reason: "Identify event",
        previous: null,
        at,
      },
    ];
  const view = () => presentation(graphData(history, null), history, null);
  assert.equal(view().records["decision-2"].note, undefined);
  history.push({
    ...history[2],
    decision: "continue",
    event: "lead",
    previous: "Checked date",
  });
  const { records } = view();
  assert.equal(records["decision-2"].note, "Checked date");
  assert.equal(records["decision-3"].note, undefined);
  assert.equal(records["decision-3"].parent, "decision-2");
});
test("discovery time and the decision survive later events", async () => {
  const { presentation } = await import("./layout.js"),
    { graphData } = await import("./archive.js");
  const at = "2026-12-19T10:00:00Z";
  const step = {
    type: "skill",
    event: "submitted",
    decision: "open",
    trigger: "claim",
    thread: "flight",
    reason: "Check",
    previous: null,
    at,
  };
  for (const decision of ["abandon", "defer"]) {
    const events = [
      { type: "claim", at, text: "Airport closed" },
      { type: "start", at },
      step,
      {
        ...step,
        event: "fact_check",
        trigger: "https://example.org",
        previous: "Found",
        decision: "continue",
      },
      {
        ...step,
        decision,
        event: "leave",
        previous: "Unavailable",
        at: "2026-12-19T10:10:00Z",
      },
    ];
    const { records } = presentation(graphData(events), events);
    assert.equal(records["document-3"].date, "10:00:00 UTC");
    assert.ok(records["decision-4"].detail.includes(decision));
  }
});
test("URL hops use the recorded purpose or readable path and retain a safe link", async () => {
  const { presentation } = await import("./layout.js");
  const url = "https://news.example/show-in-rio";
  const events = [
    { type: "claim", text: "Show", at: "" },
    { type: "web", text: url, at: "", action: { type: "open_page", url } },
  ];
  const { records } = presentation(
    { nodes: [{ id: "web-0", text: url, type: "web" }], edges: [] },
    events,
  );
  assert.equal(records["web-0"].url, url);
  assert.match(records["web-0"].summary, /show in rio/i);
});
test("node numbers follow event order and stay stable when the next search arrives", async () => {
  const { presentation } = await import("./layout.js");
  const { graphData } = await import("./archive.js");
  const at = "2026-12-19T12:00:00Z";
  const events = [
    { type: "claim", at, text: "Airport" },
    { type: "start", at },
    {
      type: "skill",
      event: "submitted",
      at,
      decision: "open",
      trigger: "claim",
      previous: null,
      reason: "Check",
      thread: "airport",
    },
  ];
  const present = () => presentation(graphData(events), events).records;
  const code = present()["decision-2"].code;
  events.push({ type: "web", at, text: "Flight log", search: true });
  assert.equal(present()["decision-2"].code, code);
  assert.ok(Number(present()["web-0"].code) > Number(code));
});
test("thread labels explain cited media and publisher without shorthand", async () => {
  const { threadNames } = await import("./threads.js");
  const origin = "https://www.aosfatos.org/check";
  const names = threadNames([
    {
      type: "skill",
      event: "media",
      thread: "ig",
      trigger: origin,
      reason: "Follow link 10",
    },
    {
      type: "skill",
      thread: "ig",
      event: "blocked",
      trigger: "https://www.instagram.com/p/abc",
      citedBy: origin,
    },
    {
      type: "skill",
      thread: "afp",
      event: "fact_check",
      trigger: "https://checamos.afp.com/story",
      reason: "Find independent records",
    },
  ]);
  assert.match(names.get("ig"), /Instagram.*Aos Fatos/);
  assert.match(names.get("afp"), /AFP/);
});
test("a followed document records a citation from the opening page", async () => {
  const { graphData } = await import("./archive.js");
  const parent = "https://example.org/check",
    url = "https://example.org/letter";
  const events = [
    { type: "claim", text: "Claim" },
    {
      type: "web",
      text: parent,
      action: { type: "read_document", url: parent },
    },
    { type: "web", text: url, action: { type: "follow_link", url, parent } },
  ];
  assert.ok(
    graphData(events, null).edges.some(
      (e) => e.type === "cites" && e.from === "web-0" && e.to === "web-1",
    ),
  );
});
