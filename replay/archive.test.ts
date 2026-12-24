import { test } from "vitest";
import assert from "node:assert/strict";
import { archive, loadArchive, timeline } from "./archive.ts";
const at = "2026-12-19T02:00:00.000Z";
const claim = "Airport closed";
const report = {
  claim,
  initialVerdict: "Supported",
  verdict: "Refuted",
  origin: null,
  facts: [
    {
      status: "checked",
      challenge: "Which day?",
      text: "Flights continued",
      citations: [
        { url: "https://example.org/#flight", quote: "Airport open" },
      ],
    },
  ],
};
const decision = (event: string) => ({
  type: "skill",
  at,
  event,
  thread: "flights",
  decision: event === "submitted" ? "open" : "continue",
  trigger: "claim",
  reason: "Check",
  previous: event === "submitted" ? null : "Observed",
});
const sample = () =>
  archive({
    plan: { model: "fixture", strategy: "primary-first", evidence: "live-web" },
    events: [
      { type: "claim", at, text: claim },
      { type: "start", at },
      decision("submitted"),
      { type: "web", at, text: "airport", search: true },
      ...["alternative", "draft", "ready", "finish"].map(decision),
      { type: "report", at },
    ],
    report,
    metrics: { status: "completed", needsRevision: false, toolCalls: 1 },
  });
test("portable JSON rehydrates the graph and the final report with no local files", () => {
  const saved = sample();
  const restored = loadArchive(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored, saved);
  const last = timeline(restored).at(-1);
  assert.ok(last?.type === "report" && last.report);
  assert.equal(last.report!.facts[0].citations[0].quote, "Airport open");
  assert.deepEqual(
    saved.graph.nodes
      .filter((n) => !["skill", "thread"].includes(n.type))
      .map((n) => n.id),
    ["claim", "web-0", "fact-0", "citation-0-0"],
  );
});
test("a corrupt or unsafe file cannot replace an investigation", () => {
  for (const edit of [
    (a) => a.version++,
    (a) => a.events.reverse(),
    (a) => (a.report!.claim = "other"),
    (a) => (a.events[1].at = "yesterday"),
    (a) => a.graph.edges.pop(),
    (a) => (a.report!.facts[0].citations[0].url = "javascript:alert(1)"),
    (a) => (a.events[2].at = "2027-01-01T00:00:00.000Z"),
  ] satisfies Array<(a: ReturnType<typeof sample>) => unknown>) {
    const a = sample();
    edit(a);
    assert.throws(() => loadArchive(a));
  }
});

test("a documented circulation bound survives transfer without establishing an origin", () => {
  const circulation = {
    by: "2026-02-22",
    description: "English account",
    url: "https://example.org/story",
  };
  const restored = loadArchive({ ...sample(), circulation });
  assert.deepEqual(restored.circulation, circulation);
  assert.equal(restored.report?.origin, null);
  assert.throws(() =>
    loadArchive({
      ...sample(),
      circulation: { ...circulation, by: "2026-02-30" },
    }),
  );
  assert.throws(() =>
    loadArchive({
      ...sample(),
      circulation: { ...circulation, url: "javascript:bad()" },
    }),
  );
});
test("replay rejects a completed investigation that could never pass live validation", () => {
  const saved = sample();
  assert.throws(() =>
    archive({
      ...saved,
      events: saved.events.filter((e) => e.type !== "web"),
      metrics: { ...saved.metrics, toolCalls: 0 },
    }),
  );
  assert.throws(() =>
    archive({ ...saved, report: { ...saved.report, origin: "invented" } }),
  );
  const changed = structuredClone(saved);
  changed.report!.facts[0].status = "unverified";
  assert.throws(() => loadArchive(changed));
});
test("complete runs need a finished trace and failed runs cannot claim invented activations", () => {
  const data = sample();
  assert.throws(() =>
    archive({ ...data, events: data.events.filter((e) => e.type !== "skill") }),
  );
  const failed = archive({
    ...data,
    report: null,
    metrics: {
      status: "failed",
      toolCalls: 0,
      activations: [{ skill: "invented" }],
    },
    events: [...data.events.slice(0, 2), { type: "failed", at }],
  });
  assert.deepEqual(failed.metrics.activations, []);
});
test("only documented relations propagate from cited findings to the claim", async () => {
  const { presentation } = await import("./layout.ts");
  const data = sample();
  for (const relation of [
    "contradicts",
    "supports",
    "contextualizes",
    "insufficient",
  ]) {
    const fact = { ...report!.facts[0], relation };
    const saved = archive({ ...data, report: { ...report, facts: [fact] } });
    const restored = loadArchive(saved);
    const { records } = presentation(
      restored.graph,
      restored.events,
      restored.report,
    );
    assert.equal(
      restored.graph.edges.find((e) => e.to === "fact-0")?.stance,
      relation,
    );
    assert.equal(records["fact-0"].stance, relation);
    assert.equal(records["citation-0-0"].stance, relation);
    assert.equal(records.claim.verdict, "Refuted");
    assert.equal(records["web-0"].stance, undefined);
  }
  const { records } = presentation(data.graph, data.events, data.report);
  assert.equal(records["fact-0"].stance, undefined);
});
test("uncited or unverified findings retain the raw relation but never export a decisive edge", () => {
  for (const change of [{ citations: [] }, { status: "unverified" }]) {
    const a = sample();
    Object.assign(a.report!.facts[0], { relation: "supports", ...change });
    a.metrics.needsRevision = true;
    const saved = archive(a);
    assert.equal(saved.report!.facts[0].relation, "supports");
    assert.equal(
      saved.graph.edges.find((e) => e.to === "fact-0")?.stance,
      "insufficient",
    );
  }
});
test("the submitted item and its archived copy survive replay without changing origin", async () => {
  const { readCode, shareCode } = await import("./share.ts");
  const input = sample();
  const source = {
    kind: "image" as const,
    url: "https://example.org/image.png",
    archiveUrl: "https://archive.org/copy",
  };
  input.plan.source = source;
  const saved = await readCode(await shareCode(loadArchive(input)));
  assert.deepEqual(saved.plan.source, source);
  assert.equal(saved.report?.origin, null);
  for (const bad of [
    { kind: "video" },
    { ...source, url: "javascript:bad()" },
    { ...source, archiveUrl: "https://u:p@example.org/" },
  ]) {
    assert.throws(() =>
      loadArchive({ ...input, plan: { ...input.plan, source: bad } }),
    );
  }
});
