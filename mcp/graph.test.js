import test from "node:test";
import { watch } from "node:fs";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { presentation } from "../live/layout.js";
import { trail } from "../live/trail.js";
import { graphData, loadArchive } from "../live/archive.js";
test("the chat agent opens a private graph before searching, then leaves a portable replay", async (t) => {
  const home = mkdtempSync(tmpdir() + "/armillary-launch-");
  const dir = home + "/.armillary";
  mkdirSync(dir);
  const source = "Airport closed.";
  writeFileSync(
    dir + "/averitec-dev.json",
    JSON.stringify([
      { claim: source, claim_date: "4-5-2020", label: "SECRET" },
    ]),
  );
  writeFileSync(
    home + "/browser",
    '#!/bin/sh\necho "$1" >> "$HOME/opened"\ntouch "$HOME/ready"\n',
    {
      mode: 0o700,
    },
  );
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
  // The server returns before its detached browser process necessarily runs.
  const launched = Promise.withResolvers();
  const watcher = watch(home, (_, name) => {
    if (name === "ready") launched.resolve();
  });
  t.after(() => watcher.close());
  const first = await call("start_investigation", { randomAVeriTeC: true });
  assert.equal(first.source, source);
  assert.equal(first.caseId, "averitec-0");
  assert.equal(first.time, "2020-05-04");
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
  await launched.promise;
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
  const part = {
    parent: "claim",
    passage: "record",
    reason: "Distinguish service from infrastructure.",
  };
  await call("refine_claim", {
    ...part,
    id: "old",
    proposition: "All terminals closed.",
  });
  await call("assess", {
    id: "prior",
    claim: "old",
    premises: ["record"],
    relation: "insufficient",
    reason: "No terminal data.",
  });
  await call("refine_claim", {
    ...part,
    id: "current",
    proposition: "All runways closed.",
  });
  const change = {
    target: "old",
    state: "superseded",
    replacement: "current",
    reason: "The record covers runways.",
  };
  await call("set_finding", { ...change, id: "replace" });
  await call("set_finding", {
    id: "restore",
    target: "old",
    state: "active",
    reason: "Recheck terminal data.",
  });
  await call("set_finding", { ...change, id: "replace-again" });
  await call("assess", {
    id: "result",
    claim: "current",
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
  function cards(events, report) {
    const model = graphData(events, report);
    return Object.values(
      trail(presentation(model, events, report).records, model.edges, !!report)
        .cards,
    );
  }
  const final = cards(data.events, data.report);
  assert.deepEqual(
    final.filter((c) => c.inactive).map((c) => c.summary),
    ["All terminals closed.", "No terminal data."],
  );
  assert.ok(
    final.some((c) => c.summary === "All runways closed." && !c.inactive),
  );
  assert.equal(
    final.filter((c) => c.summary === "The airport remained open.").length,
    1,
  );
  const runway = (c) => c.summary === "All runways closed.";
  assert.equal(final.find(runway).edgeStance, "contradicts");
  assert.equal(final.find((c) => c.inactive).edgeStance, undefined);
  const assessed = data.events.findIndex((e) => e.finding?.id === "result");
  assert.equal(
    cards(data.events.slice(0, assessed + 1)).find(runway).edgeStance,
    "contradicts",
  );
  const liveCards = cards(data.events.slice(0, assessed + 1));
  assert.deepEqual(
    {
      retiredStance: final.find((c) => c.summary === "No terminal data.")
        .stance,
      evidence: liveCards.find((c) => c.url === "https://example.org/record")
        .edgeStance,
    },
    { retiredStance: "insufficient", evidence: "contradicts" },
  );
  const restored = data.events.findIndex((e) => e.finding?.id === "restore");
  assert.equal(
    cards(data.events.slice(0, restored)).filter((c) => c.inactive).length,
    2,
  );
  assert.equal(
    cards(data.events.slice(0, restored + 1)).filter((c) => c.inactive).length,
    0,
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
  "refined scope",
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
    if (scenario === "refined scope") {
      await write("record_passage", {
        id: "bulletin",
        parent: thread,
        quote: "Check the runway log.",
        url: "https://example.org/log",
        locator: "notice",
        retrievedAt: null,
        version: null,
      });
      await write("refine_claim", {
        id: "runway",
        parent: "claim",
        passage: "bulletin",
        proposition: "Runways closed.",
        reason: "Separate services.",
      });
    }
    for (const e of ["alternative", "draft", "ready"]) await step(e);
    await write("write_report", {
      id: "report",
      claim: scenario === "refined scope" ? "runway" : "claim",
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
    if (scenario === "refined scope") {
      assert.equal(data.report.claim, "Runways closed.");
      assert.equal(data.events[0].text, source);
      assert.equal(data.plan.submittedText, undefined);
      const { records } = presentation(data.graph, data.events, data.report);
      assert.equal(records.claim.verdict, undefined);
      assert.equal(
        Object.values(records).find((c) => c.kind === "Subclaim").verdict,
        data.report.verdict,
      );
      assert.equal(data.graph.nodes.find((n) => n.id === "claim").text, source);
    }
    if (scenario === "claim scope") {
      assert.equal(data.report.claim, quote);
      assert.equal(data.events[0].text, quote);
      assert.equal(data.plan.submittedText, source);
    }
  });
}
