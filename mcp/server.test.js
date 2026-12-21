import { project } from "../semantics.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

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
  assert.match(prompt.messages[0].content.text, /scope/);
  assert.match(client.getInstructions(), /investigate/);
  const run = async (name, args, error = false) => {
    const r = await client.callTool({ name, arguments: args });
    assert.equal(!!r.isError, error, r.content[0].text);
    if (!error) return JSON.parse(r.content[0].text);
  };
  const source = "Airport closed. Local news just reported it.";
  const creation = { source, session: crypto.randomUUID(), view: "link" };
  const { session } = await run("start_investigation", creation);
  const add = (name, args, error) => run(name, { session, ...args }, error);
  const claim = { id: "closure", quote: "Airport closed." };
  await add("record_claim", { ...claim, quote: "all flights stopped" }, true);
  await add("record_claim", claim);
  await add("open_thread", {
    id: "ops",
    parent: "closure",
    question: "Did flights stop on 12 May?",
  });
  await add("record_search", {
    id: "lookup",
    parent: "ops",
    query: "airport closure 12 May",
    result: "The search returned a bulletin.",
  });
  const passage = {
    id: "bulletin",
    parent: "lookup",
    url: "https://example.org/bulletin",
    locator: "opening paragraph",
    version: null,
    retrievedAt: "2026-05-12T08:32:00Z",
    quote: "The airport authority denied the closure.",
  };
  await add("record_passage", { ...passage, url: "javascript:alert(1)" }, true);
  await add("record_passage", passage);
  await add("record_passage", passage);
  await add("record_passage", { ...passage, quote: "changed" }, true);
  const followUp = {
    id: "cargo",
    query: "cargo flight records",
    result: "Found the cargo log.",
  };
  await add("record_search", followUp, true);
  await add("record_search", { ...followUp, parent: "missing" }, true);
  await add("record_search", { ...followUp, parent: "bulletin" });
  await add("record_passage", {
    ...passage,
    id: "cargo-log",
    parent: "cargo",
    url: "https://example.org/log",
    quote: "Cargo flight departed.",
  });
  const assessment = {
    id: "denial",
    claim: "closure",
    premises: ["bulletin"],
    relation: "contextualizes",
    reason: "The bulletin confirms a denial.",
  };
  await add("assess", { ...assessment, premises: ["lookup"] }, true);
  await add("assess", assessment);
  await add("set_thread", {
    id: "stop",
    thread: "ops",
    state: "closed",
    reason: "The archive has no records.",
  });
  await add(
    "open_thread",
    { id: "later", parent: "bulletin", question: "Cargo?" },
    true,
  );
  await add(
    "record_search",
    { ...followUp, id: "closed", parent: "cargo-log" },
    true,
  );
  await add("pause", { id: "break" });
  await client.close();
  client = await connect();
  const report = {
    outcome: "unresolved",
    id: "report",
    claim: "closure",
    assessments: ["denial"],
    text: "Unresolved. The denial leaves operations unclear. Origin unknown.",
  };
  await add("write_report", report, true);
  await add("resume", { id: "continue" });
  await add(
    "write_report",
    { ...report, outcome: "supported", assessments: [], text: "Confirmed." },
    true,
  );
  await add(
    "write_report",
    { ...report, outcome: "supported", text: "Confirmed." },
    true,
  );
  await add("write_report", { ...report, id: "no-evidence", assessments: [] });
  await add("write_report", report);
  const state = await add("read_session", {});
  assert.equal(state.events.find((e) => e.id === "cargo").parent, "bulletin");
  assert.equal(state.events.find((e) => e.id === "cargo-log").parent, "cargo");
  assert.equal(state.source, source);
  const saved = state.events.find((e) => e.id === "bulletin");
  for (const key of ["locator", "version", "retrievedAt"])
    assert.equal(saved[key], passage[key]);
  assert.equal((await run("start_investigation", creation)).session, session);
  await run("start_investigation", { ...creation, source: "changed" }, true);
  assert.equal(state.events.filter((e) => e.id === "bulletin").length, 1);
  assert.equal(state.events.find((e) => e.id === "denial").claim, "closure");
  assert.equal(state.events.at(-1).text, report.text);
});

import examples from "../examples/veritrace.json" with { type: "json" };
test("Veritrace public examples are untrusted inputs, never prefilled verdicts", async (t) => {
  const client = new Client({ name: "examples", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["mcp/server.js"],
      env: { HOME: mkdtempSync(tmpdir() + "/armillary-") },
    }),
  );
  t.after(() => client.close());
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    assert.ok(!r.isError, r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  assert.deepEqual(await call("list_examples"), examples);
  const claims = {
    guadalajara: "mantienen como rehenes a turistas estadounidenses",
    springfield: "they're eating the dogs",
    shakira: "Shakira parou no meio da apresentação para declarar apoio a Lula",
    pfizer:
      "Documento oficial da própria Pfizer cita o hantavírus como reação adversa da vacina contra a Covid-19",
  };
  for (const { id, text } of examples) {
    const session = crypto.randomUUID();
    await call("start_investigation", { session, source: text, view: "link" });
    await call("record_claim", { session, id, quote: claims[id] });
    const state = await call("read_session", { session });
    assert.equal(state.source, text);
    assert.deepEqual(
      state.events.map((e) => e.action),
      ["record_claim"],
    );
  }
});
test("persistent investigations disclose the current skill and preserve the thread across pauses", async (t) => {
  const client = new Client({ name: "fixture", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["mcp/server.js"],
      env: { HOME: mkdtempSync(tmpdir() + "/case-") },
    }),
  );
  t.after(() => client.close());
  const session = crypto.randomUUID();
  const call = async (name, args = {}) =>
    client.callTool({ name, arguments: { session, ...args } });
  await call("start_investigation", { source: "Airport closed", view: "link" });
  await call("record_claim", { id: "claim", quote: "Airport closed" });
  await call("open_thread", {
    id: "airport",
    parent: "claim",
    question: "Closed?",
  });
  const first = {
    id: "choice",
    event: "submitted",
    thread: "airport",
    decision: "open",
    trigger: "claim",
    reason: "Identify event",
    previous: null,
  };
  assert.ok(
    (await call("advance", { ...first, thread: "unregistered" })).isError,
  );
  assert.ok((await call("advance", first)).isError);
  first.scope = {
    restatement: "Airport closed",
    time: null,
    place: null,
    claims: ["Airport closed"],
  };
  const result = await call("advance", first);
  assert.match(result.content[0].text, /decompose/);
  await call("advance", first);
  await call("pause", { id: "away" });
  const next = {
    ...first,
    id: "second",
    scope: undefined,
    event: "lead",
    decision: "continue",
    previous: "Closure claim",
  };
  assert.ok((await call("advance", next)).isError);
  await call("resume", { id: "back" });
  assert.match((await call("advance", next)).content[0].text, /trace-origin/);
  const saved = JSON.parse((await call("read_session")).content[0].text);
  assert.equal(saved.events.filter((e) => e.action === "advance").length, 2);
  const toggle = (state) =>
    call("set_thread", { id: state, thread: "airport", state, reason: "test" });
  await toggle("closed");
  assert.ok((await call("advance", { ...next, id: "closed-attempt" })).isError);
  await toggle("open");
  assert.ok(
    !(
      await call("advance", {
        ...next,
        id: "resume-lead",
        previous: null,
        decision: "switch",
      })
    ).isError,
  );
  assert.ok(
    !(
      await call("advance", {
        ...next,
        id: "stop-lead",
        event: "leave",
        decision: "abandon",
      })
    ).isError,
  );
  const search = {
    id: "search",
    parent: "airport",
    query: "flights",
    result: "no results",
  };
  assert.ok((await call("record_search", search)).isError);
  assert.ok(
    !(
      await call("advance", {
        ...next,
        id: "retry-lead",
        decision: "reopen",
        previous: null,
      })
    ).isError,
  );
  assert.ok(!(await call("record_search", search)).isError);
});

test("a waiver prompts separate findings on absence, duty, delay and cause", async (t) => {
  const client = new Client({ name: "fixture", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["mcp/server.js"],
      env: { HOME: mkdtempSync(tmpdir() + "/refine-") },
    }),
  );
  t.after(() => client.close());
  const session = crypto.randomUUID();
  async function call(name, args = {}, error = false) {
    const r = await client.callTool({ name, arguments: { session, ...args } });
    assert.equal(!!r.isError, error, r.content[0].text);
    if (!error) return JSON.parse(r.content[0].text);
  }
  const source =
    "The pilot missed a required review and got another month to comply.";
  await call("start_investigation", { source, view: "link" });
  await call("record_claim", { id: "review", quote: source });
  await call("open_thread", {
    id: "attendance",
    parent: "review",
    question: "Was attendance required?",
  });
  await call("record_passage", {
    id: "minutes",
    parent: "attendance",
    url: "https://example.org/minutes",
    locator: "item 4",
    version: null,
    retrievedAt: null,
    quote:
      "The absent pilot was excused. The board postponed review one month for repairs.",
  });
  const assessment = {
    id: "early",
    claim: "review",
    premises: ["minutes"],
    relation: "contextualizes",
    reason: "The pilot was absent.",
  };
  await call("assess", assessment);
  await call("advance", {
    id: "initial",
    event: "submitted",
    thread: "attendance",
    decision: "open",
    previous: null,
    trigger: "claim",
    reason: "Check review",
    scope: { claims: [source], restatement: source, time: null, place: null },
  });
  const part = {
    id: "absent",
    parent: "review",
    passage: "minutes",
    proposition: "The pilot was absent.",
    reason: "The waiver separates absence from duty.",
  };
  await call("refine_claim", part);
  assert.ok((await call("refine_claim", part)).duplicate);
  await call(
    "refine_claim",
    { ...part, id: "bad", parent: "attendance" },
    true,
  );
  await call("refine_claim", { ...part, id: "bad", passage: "early" }, true);
  await call("open_thread", {
    id: "check",
    parent: "absent",
    question: "Who attended?",
  });
  const assessments = [];
  for (const [id, proposition, relation, reason] of [
    ["absent", part.proposition, "supports", "Minutes record absence."],
    [
      "duty",
      "Attendance was required.",
      "contradicts",
      "The board excused the pilot.",
    ],
    [
      "delay",
      "Review moved one month.",
      "supports",
      "Minutes give that interval.",
    ],
    [
      "cause",
      "The delay remedied nonattendance.",
      "contradicts",
      "The board cited repairs.",
    ],
  ]) {
    if (id !== "absent")
      await call("refine_claim", { ...part, id, proposition, reason });
    assessments.push(id + "-finding");
    await call("assess", {
      ...assessment,
      id: assessments.at(-1),
      claim: id,
      relation,
      reason,
    });
  }
  const report = {
    id: "report",
    claim: "review",
    assessments,
    outcome: "mixed",
    text: "Absence and delay confirmed. Attendance was excused and repairs caused the delay.",
  };
  await call(
    "write_report",
    { ...report, assessments: assessments.slice(0, 2) },
    true,
  );
  await call("write_report", { ...report, claim: "absent" }, true);
  await call("write_report", report);
  await call("refine_claim", {
    ...part,
    id: "in-person",
    parent: "duty",
    proposition: "Personal attendance was mandatory.",
  });
  await call("write_report", { ...report, id: "revision" }, true);
  await call("assess", {
    ...assessment,
    id: "personal",
    claim: "in-person",
    relation: "contradicts",
    reason: "The pilot was excused.",
  });
  await call("write_report", {
    ...report,
    id: "revision",
    assessments: [
      "absent-finding",
      "personal",
      "delay-finding",
      "cause-finding",
    ],
  });
  await call("open_thread", {
    id: "duty-thread",
    parent: "duty",
    question: "What did the board require?",
  });
  const change = {
    id: "replace",
    target: "duty",
    state: "superseded",
    replacement: "terms",
    reason: "Separate the actual terms from personal attendance.",
  };
  await call("set_finding", change, true);
  await call("refine_claim", {
    ...part,
    id: "terms",
    proposition: "The pilot had no permission to be absent.",
  });
  await call("set_finding", { ...change, replacement: "in-person" }, true);
  await call("set_finding", change);
  assert.ok((await call("set_finding", change)).duplicate);
  await call(
    "advance",
    {
      id: "obsolete",
      event: "lead",
      thread: "duty-thread",
      decision: "open",
      trigger: "claim",
      previous: "Review",
      reason: "Check rules",
    },
    true,
  );
  await call(
    "assess",
    { ...assessment, id: "stale", claim: "in-person" },
    true,
  );
  await call(
    "write_report",
    { ...report, id: "stale", assessments: [...assessments, "personal"] },
    true,
  );
  const drop = {
    id: "drop",
    target: "terms",
    state: "dead_end",
    reason: "The wording presumes a separate permit.",
  };
  await call("set_finding", { ...drop, target: "minutes" }, true);
  await call("set_finding", drop);
  const current = {
    ...report,
    id: "short",
    assessments: assessments.filter((id) => id !== "duty-finding"),
  };
  await call("write_report", current);
  await call("set_finding", { ...drop, id: "omit", target: "cause-finding" });
  await call("write_report", { ...current, id: "retry" }, true);
  await call("set_finding", {
    ...drop,
    id: "restore",
    target: "cause-finding",
    state: "active",
    reason: "The minutes explicitly give a cause.",
  });
  await call("write_report", { ...current, id: "retry" });
  const { events, inactive } = await call("read_session");
  assert.deepEqual(
    new Set(inactive),
    new Set(["duty", "duty-finding", "in-person", "personal", "terms"]),
  );
  assert.equal(events.filter((e) => e.action === "refine_claim").length, 6);
  assert.equal(events.find((e) => e.id === "early").claim, "review");
  await call("set_finding", {
    ...drop,
    id: "restore-duty",
    target: "duty",
    state: "active",
  });
  await call("set_finding", {
    ...drop,
    id: "omit-personal",
    target: "personal",
  });
  await call("set_finding", { ...drop, id: "omit-duty", target: "duty" });
  await call("set_finding", {
    ...drop,
    id: "reinstate",
    target: "duty",
    state: "active",
  });
  assert.deepEqual(
    new Set((await call("read_session")).inactive),
    new Set(["terms", "personal"]),
  );
  for (const event of ["alternative", "draft", "ready", "finish"])
    await call("advance", {
      id: "end-" + event,
      event,
      thread: "attendance",
      decision: "continue",
      trigger: "claim",
      previous: "Reviewed the evidence",
      reason: "Complete the review",
    });
  await call("refine_claim", { ...part, id: "too-late" }, true);
  await call("set_finding", { ...drop, id: "too-late" }, true);
  assert.ok((await call("refine_claim", part)).duplicate);
  const nodes = project({ source, events })["@graph"];
  const node = (id) => nodes.find((n) => n["schema:identifier"] === id);
  const ref = (id) => ({ "@id": node(id)["@id"] });
  assert.deepEqual(node("replace")["arm:replacement"], ref("terms"));
  assert.deepEqual(node("replace")["arm:target"], ref("duty"));
  assert.equal(node("replace")["arm:state"], "superseded");
  assert.equal(node("initial")["arm:scope"]["@value"].claims[0], source);
  assert.equal(node("absent")["schema:text"], part.proposition);
  assert.equal(node("absent")["schema:appearance"], undefined);
  assert.deepEqual(node("absent")["arm:refines"], ref("review"));
  assert.deepEqual(node("absent")["arm:promptedBy"], ref("minutes"));
  assert.deepEqual(node("personal")["arm:target"], ref("in-person"));
  assert.equal(node("absent")["schema:description"], part.reason);
});
