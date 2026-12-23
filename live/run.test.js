import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { score } from "./score.js";
const url = "https://example.org/log";
const report = {
  claim: "Airport closed",
  verdict: "Refuted",
  initialVerdict: "Supported",
  language: "pt-BR",
  headline: "O aeroporto permaneceu aberto",
  labels: null,
  origin: null,
  facts: [
    {
      text: "Airport open",
      relation: "contradicts",
      relevance: 3,
      citations: [{ url, quote: "Airport open" }],
      challenge: "Check timezone",
      status: "checked",
    },
  ],
};
test("one live conversation sees only the selected instructions and records web use", () => {
  const root = mkdtempSync(tmpdir() + "/armillary-live-");
  const plan = {
    language: "pt-BR",
    model: "fixture-model",
    source: { kind: "url", url: "https://example.org/original" },
    effort: "low",
    strategy: "primary-first",
    evidence: "live-web",
  };
  writeFileSync(root + "/plan", JSON.stringify(plan));
  writeFileSync(root + "/claim", report.claim);
  writeFileSync(
    root + "/codex",
    `#!/usr/bin/env node
 const fs=require("node:fs"),args=process.argv.slice(2)
 const out=require("node:path").dirname(args[args.indexOf("--output-last-message")+1])
 if(!fs.readFileSync(out+"/notebook.txt","utf8").includes("Airport closed"))throw Error("missing initial claim")
 fs.appendFileSync("${root}/calls",JSON.stringify({args,prompt:fs.readFileSync(0,"utf8")})+"\\n")
 fs.writeFileSync(args[args.indexOf("--output-last-message")+1],JSON.stringify(${JSON.stringify({ ...report, claim: undefined })}))
 const advance=event=>console.log(JSON.stringify({type:"item.completed",item:{type:"mcp_tool_call",server:"armillary",tool:"advance",status:"completed",arguments:{scope:event==="submitted"?{restatement:"O aeroporto fechou",time:null,place:null,claims:["O aeroporto fechou"]}:undefined,decision:event==="submitted"?"open":"continue",event,thread:"flights",reason:"Check airport",trigger:"claim",previous:event==="submitted"?null:"Observed"}}}))
 advance("submitted")
 for(const query of ["Airport open"," airport  OPEN "])console.log(JSON.stringify({type:"item.completed",item:{type:"web_search",query,action:{type:"search",query}}}))
 for(const event of ["alternative","draft","ready","finish"])advance(event)
 console.log(JSON.stringify({type:"turn.completed",usage:{input_tokens:42,cached_input_tokens:4,output_tokens:9}}))
 if(process.env.FAIL_TEST){console.error('PRIVATE_MARKER');console.log(JSON.stringify({type:'turn.failed',error:{message:'PRIVATE_MARKER'}}));console.log(JSON.stringify({type:"turn.completed",usage:{output_tokens:1}}));process.exitCode=1}
`,
    { mode: 0o700 },
  );
  execFileSync(
    process.execPath,
    ["live/run.js", root + "/plan", root + "/claim", root + "/run"],
    { env: { ...process.env, PATH: root + ":" + process.env.PATH } },
  );
  assert.doesNotMatch(
    readFileSync(root + "/run/schema.json", "utf8"),
    /"format": "uri"/,
  );
  const calls = readFileSync(root + "/calls", "utf8")
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
  assert.equal(calls.length, 1);
  assert.ok(
    JSON.parse(
      readFileSync(root + "/run/schema.json"),
    ).properties.facts.items.required.includes("relation"),
  );
  assert.match(calls[0].prompt, /contradicts/);
  assert.match(calls[0].prompt, /relevance/);
  assert.match(calls[0].prompt, /headline/);
  assert.match(calls[0].prompt, /empty citations array/);
  assert.match(calls[0].prompt, /pt-BR/);
  assert.ok(
    calls[0].args.some(
      (s) => s.startsWith("mcp_servers.armillary.args=") && s.includes("pt-BR"),
    ),
  );
  assert.match(calls[0].prompt, /any relevant language/);
  assert.ok(calls[0].args.includes('model_reasoning_effort="low"'));
  assert.ok(
    calls[0].args.includes("--search") && calls[0].args.includes(plan.model),
  );
  assert.match(calls[0].prompt, /Airport closed/);
  assert.doesNotMatch(
    calls[0].prompt,
    /challenge-first|fixture-model|benchmark|primary-first/,
  );
  const m = JSON.parse(readFileSync(root + "/run/metrics.json"));
  assert.equal(m.activations[0].webCalls, 2);
  assert.equal(m.toolCalls, 2);
  assert.equal(m.repeatedQueries, 1);
  assert.equal(m.tokens.input, 42);
  assert.equal(m.tokens.output, 9);
  assert.equal(m.selfReportedVerdictChanged, true);
  assert.equal(m.correct, null);
  assert.equal(m.citationsVerified, null);
  assert.equal(m.status, "completed");
  const file = JSON.parse(readFileSync(root + "/run/investigation.json"));
  assert.equal(file.version, 1);
  assert.equal(file.events[2].scope.time, null);
  assert.match(
    readFileSync(root + "/run/notebook.txt", "utf8"),
    /O aeroporto fechou/,
  );
  assert.ok(
    !Object.hasOwn(
      JSON.parse(readFileSync(root + "/run/schema.json")).properties,
      "claim",
    ),
  );
  assert.deepEqual(file.graph.nodes.find((n) => n.id === "web-0").skills, [
    "decompose",
  ]);
  assert.deepEqual(file.report, report);
  assert.deepEqual(file.metrics, m);
  assert.deepEqual(file.plan, plan);
  const notebook = readFileSync(root + "/run/notebook.txt", "utf8");
  assert.match(
    notebook,
    /Check airport[\s\S]*Airport open[\s\S]*Observed[\s\S]*Refutada/,
  );
  assert.deepEqual(
    readFileSync(root + "/run/events.jsonl", "utf8")
      .trim()
      .split("\n")
      .map((s) => JSON.parse(s)),
    file.events,
  );
  assert.deepEqual(
    file.events.map((e) => e.type),
    [
      "claim",
      "start",
      "skill",
      "web",
      "web",
      "skill",
      "skill",
      "skill",
      "skill",
      "report",
    ],
  );
  assert.ok(file.events.every((e) => Number.isFinite(Date.parse(e.at))));
  assert.deepEqual(file.graph.edges.at(-1), {
    from: "fact-0",
    to: "citation-0-0",
    type: "cites",
  });
  assert.throws(
    () =>
      execFileSync(
        process.execPath,
        ["live/run.js", root + "/plan", root + "/claim", root + "/failed"],
        {
          stdio: "pipe",
          env: {
            ...process.env,
            FAIL_TEST: "1",
            PATH: root + ":" + process.env.PATH,
          },
        },
      ),
    (error) => {
      assert.doesNotMatch(String(error.stderr), /PRIVATE_MARKER/);
      assert.match(String(error.stderr), /live_run/);
      return true;
    },
  );
  const failed = JSON.parse(readFileSync(root + "/failed/metrics.json"));
  assert.equal(failed.status, "failed");
  const partial = JSON.parse(readFileSync(root + "/failed/investigation.json"));
  assert.equal(partial.report, null);
  assert.match(
    readFileSync(root + "/failed/notebook.txt", "utf8"),
    /Falha na investigação/,
  );
  assert.equal(partial.events.at(-1).type, "failed");
  assert.equal(failed.tokens.input, null);
  assert.equal(failed.tokens.output, 10);
});
test("human grades stay separate from self checks and missing labels", () => {
  const m = score(report, {
    expected: "Refuted",
    relevant: [url, "https://example.org/second"],
    groups: [[url]],
    multiHop: [0],
    originCorrect: false,
    claimPreserved: true,
    unsupported: [],
    beforeIntervention: "Supported",
  });
  assert.equal(m.precision, 1);
  assert.equal(m.recall, 0.5);
  assert.equal(m.independentGroupsCovered, 1);
  assert.equal(m.successfulMultiHop, 1);
  assert.equal(m.originCorrect, false);
  assert.equal(m.claimPreserved, true);
  assert.equal(m.unsupportedFacts, 0);
  assert.equal(m.interventionDelta, 1);
  assert.equal(score(report).unsupportedFacts, null);
  assert.equal(
    score(
      { ...report, verdict: "Not Enough Evidence" },
      { expected: "Not Enough Evidence" },
    ).appropriateAbstention,
    true,
  );
  assert.throws(() => score(report, { unsupported: [4] }));
  assert.equal(
    score({ ...report, facts: [{ ...report.facts[0], status: "disputed" }] })
      .needsRevision,
    true,
  );
});
test("unknown human judgements stay null even when explicitly left blank", () => {
  assert.equal(
    score(report, { unsupported: null, expected: null }).correct,
    null,
  );
  assert.throws(() => score(report, { groups: [[url], [url]] }));
});
test("model presets resolve before launch and preserve explicit research plans", async () => {
  const { resolvePlan } = await import("./inputs.js");
  const base = { strategy: "primary-first", evidence: "live-web" };
  assert.deepEqual(resolvePlan({ ...base, model: "light" }), {
    ...base,
    model: "gpt-6-luna",
    effort: "high",
  });
  assert.deepEqual(resolvePlan({ ...base, model: "heavy" }), {
    ...base,
    model: "gpt-6.3-astra",
    effort: "low",
  });
  assert.throws(() => resolvePlan({ ...base, model: "heavy", effort: "high" }));
  assert.deepEqual(resolvePlan({ ...base, model: "fixture-model" }), {
    ...base,
    model: "fixture-model",
  });
});

test("malformed input stays off the terminal", () => {
  const dir = mkdtempSync(tmpdir() + "/live-plan-");
  writeFileSync(dir + "/bad", "PRIVATE_MARKER");
  for (const entry of ["live/run.js", "live/watch.js"])
    assert.throws(
      () =>
        execFileSync(process.execPath, [entry, dir + "/bad", dir + "/bad"], {
          stdio: "pipe",
        }),
      (error) => {
        assert.doesNotMatch(String(error.stderr), /PRIVATE_MARKER/);
        assert.match(String(error.stderr), /incidentId/);
        return true;
      },
    );
});
