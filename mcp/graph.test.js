import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { loadArchive } from "../live/archive.js";
test("the chat agent opens a private graph before searching, then leaves a portable replay", async (t) => {
  const home = mkdtempSync(tmpdir() + "/armillary-launch-");
  const dir = home + "/.armillary";
  mkdirSync(dir);
  const source = "Airport closed.";
  writeFileSync(
    dir + "/averitec-dev.json",
    JSON.stringify([{ claim: source, label: "SECRET" }]),
  );
  writeFileSync(home + "/browser", '#!/bin/sh\necho "$1" >> "$HOME/opened"\n', {
    mode: 0o700,
  });
  const client = new Client({ name: "entry", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["mcp/server.js"],
      env: { HOME: home, ARMILLARY_BROWSER: home + "/browser" },
    }),
  );
  t.after(() => client.close());
  const session = crypto.randomUUID();
  const call = async (name, args = {}, error = false) => {
    const r = await client.callTool({ name, arguments: { session, ...args } });
    assert.equal(!!r.isError, error, r.content[0].text);
    if (!error) return JSON.parse(r.content[0].text);
  };
  const first = await call("start_investigation", { randomAVeriTeC: true });
  assert.equal(first.source, source);
  assert.equal(first.caseId, "averitec-0");
  assert.doesNotMatch(JSON.stringify(first), /SECRET/);
  assert.equal(
    (await call("start_investigation", { randomAVeriTeC: true })).url,
    first.url,
  );
  assert.match(first.url, /^http:\/\/127\.0\.0\.1:/);
  assert.match(await (await fetch(first.url)).text(), /open-report/);
  assert.equal((await call("viewer_status")).connected, false);
  const res = await fetch(first.url + "events");
  const reader = res.body.getReader();
  let text = "";
  async function until(pattern) {
    while (!pattern.test(text)) {
      const chunk = await reader.read();
      assert.ok(!chunk.done);
      text += new TextDecoder().decode(chunk.value);
    }
  }
  await until(/Airport closed/);
  assert.equal((await call("viewer_status")).connected, true);
  assert.equal(readFileSync(home + "/opened", "utf8").trim(), first.url);
  await call("record_claim", { id: "claim", quote: source });
  await call("open_thread", {
    id: "airport",
    parent: "claim",
    question: "Closed?",
  });
  const step = (event) =>
    call("advance", {
      id: event,
      event,
      decision: event === "submitted" ? "open" : "continue",
      thread: "airport",
      trigger: "claim",
      reason: "Check airport",
      previous: event === "submitted" ? null : "Read records",
      ...(event === "submitted"
        ? {
            scope: {
              restatement: source,
              claims: [source],
              time: null,
              place: null,
            },
          }
        : {}),
    });
  await step("submitted");
  const search = {
    id: "search",
    parent: "airport",
    query: "airport status",
    result: "Bulletin",
  };
  await call("record_search", search);
  await call("record_search", search);
  await until(/airport status/);
  await call("record_passage", {
    id: "passage",
    parent: "search",
    quote: "All runways open",
    url: "https://example.org/airport",
    locator: "title",
    retrievedAt: null,
    version: null,
  });
  const hop = (id, parent) =>
    call("record_passage", {
      id,
      parent,
      url: "https://example.org/" + id,
      quote: "All runways open",
      locator: "title",
      retrievedAt: null,
      version: null,
    });
  await hop("reference", "passage");
  await call("link_citation", { id: "link", from: "passage", to: "reference" });
  await call("record_search", {
    ...search,
    id: "next",
    parent: "reference",
    query: "find record",
  });
  await hop("record", "next");
  await call("assess", {
    id: "result",
    claim: "claim",
    premises: ["record"],
    relation: "contradicts",
    reason: "The airport remained open.",
  });
  for (const e of ["alternative", "draft", "ready"]) await step(e);
  await call("write_report", {
    id: "report",
    claim: "claim",
    assessments: ["result"],
    text: "Flights continued. </script>",
    outcome: "contradicted",
  });
  await step("finish");
  await until(/"archive":/);
  await reader.cancel();
  const files = await call("open_graph");
  const data = loadArchive(JSON.parse(readFileSync(files.json, "utf8")));
  assert.ok(
    data.graph.edges.some(
      (e) => e.type === "cites" && e.from === "web-1" && e.to === "web-2",
    ),
  );
  assert.ok(
    data.graph.edges.some(
      (e) => e.type === "led_to" && e.from === "web-2" && e.to === "web-4",
    ),
  );
  assert.equal(data.report.verdict, "Refuted");
  assert.equal(data.report.facts[0].citations[0].quote, "All runways open");
  assert.equal(
    data.events.filter((e) => e.text === "airport status").length,
    1,
  );
  assert.equal(data.report.initialVerdict, null);
  assert.match(data.report.summary, /Flights continued/);
  assert.doesNotMatch(
    readFileSync(files.html, "utf8"),
    /Flights continued. <\/script>/,
  );
  const second = crypto.randomUUID();
  await call(
    "start_investigation",
    { session: second, source, sourceUrl: "file:///etc/passwd" },
    true,
  );
  const other = await call("start_investigation", {
    session: second,
    source,
    sourceUrl: "https://example.org/",
  });
  assert.notEqual(other.url, first.url);
  assert.match(
    (await call("read_session", { session: second })).sourceUrl,
    /example.org/,
  );
});

for (const scenario of [
  "no web",
  "thread switch",
  "second client",
  "claim scope",
]) {
  test("replay after " + scenario, async (t) => {
    const home = mkdtempSync(tmpdir() + "/armillary-case-"),
      session = crypto.randomUUID();
    async function connect() {
      const client = new Client({ name: "session", version: "1" });
      await client.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: ["mcp/server.js"],
          env: { HOME: home },
        }),
      );
      t.after(() => client.close());
      const guide = (await client.getPrompt({ name: "investigate" }))
        .messages[0].content.text;
      assert.match(guide, /open_graph/);
      assert.match(guide, /randomAVeriTeC/);
      assert.match(guide, /default browser/);
      return async (name, args = {}) => {
        const result = await client.callTool({
          name,
          arguments: { session, ...args },
        });
        assert.ok(!result.isError, result.content[0].text);
        return JSON.parse(result.content[0].text);
      };
    }
    const original = await connect();
    let write = original;
    const quote = "Airport closed.",
      source = quote + " Flights cancelled.";
    await write("start_investigation", { view: "link", source });
    await write("record_claim", { id: "claim", quote });
    let thread = "flights";
    await write("open_thread", {
      id: thread,
      parent: "claim",
      question: "Closed?",
    });
    const step = (event, previous = "Checked") =>
      write("advance", {
        id: event,
        event,
        thread,
        decision: previous ? "continue" : "open",
        previous,
        trigger: "claim",
        reason: "Check airport",
        ...(event === "submitted"
          ? {
              scope: {
                restatement: source,
                time: null,
                place: null,
                claims: [quote],
              },
            }
          : {}),
      });
    await step("submitted", null);
    if (scenario === "thread switch") {
      await write("set_thread", {
        id: "closed",
        thread,
        state: "closed",
        reason: "Finished",
      });
      thread = "terminal";
      await write("open_thread", {
        id: thread,
        parent: "claim",
        question: "Open?",
      });
      await step("lead", null);
    }
    if (scenario === "second client") {
      await write("pause", { id: "pause" });
      write = await connect();
      await write("open_graph", { view: "link" });
      await write("resume", { id: "resume" });
    }
    if (scenario !== "no web")
      await write("record_search", {
        id: "query",
        parent: thread,
        query: "airport",
        result: "No records",
      });
    for (const e of ["alternative", "draft", "ready"]) await step(e);
    await write("write_report", {
      id: "report",
      claim: "claim",
      outcome: "unresolved",
      assessments: [],
      text: "Missing records.",
    });
    await step("finish");
    const read = scenario === "no web" ? await connect() : original;
    const files = await read("open_graph", { view: "link" });
    assert.ok(files.json);
    const data = loadArchive(JSON.parse(readFileSync(files.json, "utf8")));
    assert.equal(data.report.verdict, "Not Enough Evidence");
    if (scenario === "claim scope") {
      assert.equal(data.report.claim, quote);
      assert.equal(data.events[0].text, quote);
      assert.equal(data.plan.submittedText, source);
    }
  });
}
